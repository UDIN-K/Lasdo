"""
Training, 5-fold CV, 3-model comparison (MultinomialNB, LogisticRegression, Calibrated LinearSVC),
validation threshold tuning (T_low, T_high), and evaluation report generation for Lasdo Intent Classifier.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from preprocess import PROTECTED_WORDS, SELECTIVE_STOPWORDS, SLANG_MAP, preprocess_text

ROOT_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = ROOT_DIR / "backend" / "data" / "intents.json"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
PIPELINE_PATH = ARTIFACTS_DIR / "intent_pipeline.joblib"
METADATA_PATH = ARTIFACTS_DIR / "intent_metadata.json"
REPORTS_DIR = ROOT_DIR / "backend" / "reports"
REPORT_JSON_PATH = REPORTS_DIR / "intent_evaluation.json"
REPORT_MD_PATH = REPORTS_DIR / "intent_evaluation.md"

RANDOM_STATE = 42

ACCEPTANCE_TEST_CASES = [
    "Lapangan kosong jam 19.00 malam ini?",
    "Berapa harga sewa per jam?",
    "Saya mau booking lapangan A besok jam 20.00",
    "Cek status pembayaran booking LFF-2611-001",
    "Lapangan buka sampai jam berapa?",
    "Bisa bayar pakai QRIS?",
    "Ramai tidak jam 18.00 nanti?",
    "Alamat lapangannya di mana?",
    "Halo, selamat pagi",
    "Cuaca hari ini bagaimana?",
    "asdfghjkl",
]


def load_and_validate_dataset() -> Tuple[List[Dict[str, str]], Dict[str, Any]]:
    raw = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    test_raw_set = {t.strip().lower() for t in ACCEPTANCE_TEST_CASES}
    test_prep_set = {preprocess_text(t) for t in ACCEPTANCE_TEST_CASES if preprocess_text(t)}

    samples: List[Dict[str, str]] = []
    seen_prep: set[Tuple[str, str]] = set()
    removed_duplicates = 0

    for group in raw["intents"]:
        intent = group["intent"]
        for text in group["examples"]:
            if text.strip().lower() in test_raw_set:
                raise ValueError(f"Kebocoran uji: kalimat '{text}' identik dengan acceptance test!")
            prep = preprocess_text(text)
            if prep and prep in test_prep_set:
                raise ValueError(
                    f"Kebocoran uji setelah preprocessing: '{text}' -> '{prep}' sama dengan acceptance test!"
                )
            key = (intent, prep)
            if key in seen_prep:
                removed_duplicates += 1
                continue
            seen_prep.add(key)
            samples.append({"intent": intent, "raw": text, "preprocessed": prep})

    stats = {
        "totalRawSamples": sum(len(g["examples"]) for g in raw["intents"]),
        "deduplicatedSamples": len(samples),
        "removedNormalizedDuplicates": removed_duplicates,
        "numIntents": len(raw["intents"]),
        "isSyntheticData": bool(raw.get("metadata", {}).get("isSyntheticData", True)),
        "perIntentCounts": {
            g["intent"]: sum(1 for s in samples if s["intent"] == g["intent"])
            for g in raw["intents"]
        },
    }
    return samples, stats


def build_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        ngram_range=(1, 2),
        analyzer="word",
        sublinear_tf=True,
        min_df=1,
        token_pattern=r"(?u)\b[a-z0-9_]+\b",
    )


def build_candidate_models() -> Dict[str, Any]:
    return {
        "Multinomial Naive Bayes": MultinomialNB(alpha=0.3),
        "Logistic Regression (Multinomial)": LogisticRegression(
            C=3.0,
            max_iter=1000,
            solver="lbfgs",
            random_state=RANDOM_STATE,
        ),
        "LinearSVC + CalibratedClassifierCV": CalibratedClassifierCV(
            estimator=LinearSVC(C=1.0, random_state=RANDOM_STATE),
            cv=5,
            method="sigmoid",
        ),
    }


def select_thresholds_on_validation(
    y_val: List[str],
    probs_val: np.ndarray,
    classes: np.ndarray,
) -> Dict[str, Any]:
    """
    Pilih T_low dan T_high secara terstruktur dari distribusi confidence pada validation set.
    - T_low memfilter prediksi berkeyakinan sangat rendah / out-of-distribution ke 'fallback'.
    - T_high memisahkan zona ragu-ragu ('clarification') dari eksekusi langsung ('faq'/'action').
    """
    top_idx = np.argmax(probs_val, axis=1)
    top_conf = probs_val[np.arange(len(y_val)), top_idx]
    preds = classes[top_idx]

    in_domain_correct_confs = [
        float(c)
        for y_true, y_pred, c in zip(y_val, preds, top_conf)
        if y_true != "lainnya" and y_true == y_pred
    ]
    in_domain_wrong_confs = [
        float(c)
        for y_true, y_pred, c in zip(y_val, preds, top_conf)
        if y_true != "lainnya" and y_true != y_pred
    ]

    # Grid search sederhana pada validation set untuk memilih pasangan (T_low, T_high)
    # yang memaksimalkan akurasi pada sampel yang dieksekusi langsung sambil meminimalkan false-reject.
    best_score = -1.0
    best_pair = (0.30, 0.50)
    grid_summary: List[Dict[str, Any]] = []

    for t_low in (0.25, 0.30, 0.35):
        for t_high in (0.45, 0.50, 0.55, 0.60):
            if t_high <= t_low:
                continue
            direct_total = 0
            direct_correct = 0
            clarify_total = 0
            fallback_in_domain = 0
            fallback_ood = 0
            ood_total = 0

            for y_true, y_pred, conf in zip(y_val, preds, top_conf):
                if y_true == "lainnya":
                    ood_total += 1
                    if y_pred == "lainnya" or conf < t_low:
                        fallback_ood += 1
                else:
                    if conf < t_low or y_pred == "lainnya":
                        fallback_in_domain += 1
                    elif conf < t_high:
                        clarify_total += 1
                    else:
                        direct_total += 1
                        if y_true == y_pred:
                            direct_correct += 1

            in_domain_total = len(y_val) - ood_total
            direct_acc = (direct_correct / direct_total) if direct_total else 0.0
            direct_coverage = direct_total / max(1, in_domain_total)
            false_fallback_rate = fallback_in_domain / max(1, in_domain_total)
            ood_catch_rate = fallback_ood / max(1, ood_total)

            # Skor komposit: utamakan akurasi eksekusi langsung + cakupan + tangkapan OOD, penalti false-fallback
            score = (
                0.45 * direct_acc
                + 0.25 * direct_coverage
                + 0.20 * ood_catch_rate
                - 0.30 * false_fallback_rate
            )
            entry = {
                "t_low": t_low,
                "t_high": t_high,
                "directAccuracy": round(direct_acc, 4),
                "directCoverage": round(direct_coverage, 4),
                "clarificationCount": clarify_total,
                "falseFallbackInDomain": fallback_in_domain,
                "oodCatchRate": round(ood_catch_rate, 4),
                "compositeScore": round(score, 4),
            }
            grid_summary.append(entry)
            if score > best_score:
                best_score = score
                best_pair = (t_low, t_high)

    t_low_sel, t_high_sel = best_pair
    return {
        "t_low": t_low_sel,
        "t_high": t_high_sel,
        "valInDomainCorrectConf": {
            "count": len(in_domain_correct_confs),
            "min": round(min(in_domain_correct_confs), 4) if in_domain_correct_confs else None,
            "p10": round(float(np.percentile(in_domain_correct_confs, 10)), 4) if in_domain_correct_confs else None,
            "median": round(float(np.median(in_domain_correct_confs)), 4) if in_domain_correct_confs else None,
        },
        "valInDomainWrongConf": {
            "count": len(in_domain_wrong_confs),
            "max": round(max(in_domain_wrong_confs), 4) if in_domain_wrong_confs else None,
            "values": [round(v, 4) for v in in_domain_wrong_confs],
        },
        "gridSearchCandidates": sorted(grid_summary, key=lambda x: -x["compositeScore"])[:5],
        "rationale": (
            f"Dipilih T_low={t_low_sel:.2f} dan T_high={t_high_sel:.2f} dari optimasi skor komposit pada validation set "
            f"(N={len(y_val)}). Confidence di bawah {t_low_sel:.2f} (atau kelas 'lainnya') diarahkan ke fallback guardrail; "
            f"rentang [{t_low_sel:.2f}, {t_high_sel:.2f}) memicu rute klarifikasi top-3 agar kesalahan tidak langsung mengeksekusi aksi; "
            f"dan confidence >= {t_high_sel:.2f} mengeksekusi FAQ/aksi langsung."
        ),
    }


def evaluate_pipeline(
    name: str,
    clf: Any,
    X_train: List[str],
    y_train: List[str],
    X_val: List[str],
    y_val: List[str],
    X_test: List[str],
    y_test: List[str],
    labels: List[str],
) -> Tuple[Dict[str, Any], Pipeline, np.ndarray]:
    pipe = Pipeline([
        ("tfidf", build_vectorizer()),
        ("clf", clf),
    ])

    # 5-fold Stratified Cross-Validation pada data latih (70%)
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = cross_val_score(pipe, X_train, y_train, cv=skf, scoring="f1_macro")

    pipe.fit(X_train, y_train)

    # Validation metrics
    val_probs = pipe.predict_proba(X_val)
    val_preds = pipe.classes_[np.argmax(val_probs, axis=1)]
    val_macro_f1 = float(f1_score(y_val, val_preds, average="macro", zero_division=0))
    val_acc = float(accuracy_score(y_val, val_preds))

    # Test metrics + latensi inferensi (rata-rata per sampel pada test set, 30 kali pengulangan)
    t0 = time.perf_counter()
    for _ in range(30):
        test_probs = pipe.predict_proba(X_test)
    elapsed_ms = ((time.perf_counter() - t0) / (30 * len(X_test))) * 1000.0

    test_preds = pipe.classes_[np.argmax(test_probs, axis=1)]

    acc = float(accuracy_score(y_test, test_preds))
    macro_p = float(precision_score(y_test, test_preds, average="macro", zero_division=0))
    macro_r = float(recall_score(y_test, test_preds, average="macro", zero_division=0))
    macro_f1 = float(f1_score(y_test, test_preds, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(y_test, test_preds, average="weighted", zero_division=0))

    cls_rep = classification_report(
        y_test, test_preds, labels=labels, output_dict=True, zero_division=0
    )
    cm = confusion_matrix(y_test, test_preds, labels=labels).tolist()

    misclassified = []
    for text_raw, actual, probs_row in zip(X_test, y_test, test_probs):
        pred_idx = int(np.argmax(probs_row))
        pred_label = str(pipe.classes_[pred_idx])
        conf = float(probs_row[pred_idx])
        if actual != pred_label:
            misclassified.append({
                "preprocessedText": text_raw,
                "actual": actual,
                "predicted": pred_label,
                "confidence": round(conf, 4),
            })

    summary = {
        "modelName": name,
        "cvMacroF1Mean": round(float(np.mean(cv_scores)), 4),
        "cvMacroF1Std": round(float(np.std(cv_scores)), 4),
        "valAccuracy": round(val_acc, 4),
        "valMacroF1": round(val_macro_f1, 4),
        "testAccuracy": round(acc, 4),
        "testMacroPrecision": round(macro_p, 4),
        "testMacroRecall": round(macro_r, 4),
        "testMacroF1": round(macro_f1, 4),
        "testWeightedF1": round(weighted_f1, 4),
        "avgInferenceLatencyMs": round(elapsed_ms, 4),
        "perIntent": {
            lbl: {
                "precision": round(float(cls_rep[lbl]["precision"]), 4),
                "recall": round(float(cls_rep[lbl]["recall"]), 4),
                "f1": round(float(cls_rep[lbl]["f1-score"]), 4),
                "support": int(cls_rep[lbl]["support"]),
            }
            for lbl in labels
        },
        "confusionMatrix": cm,
        "misclassified": misclassified,
    }
    return summary, pipe, val_probs


def build_markdown_report(payload: Dict[str, Any]) -> str:
    lines: List[str] = []
    ds = payload["dataset"]
    prep = payload["preprocessing"]
    winner = payload["winner"]
    thresh = payload["thresholds"]
    labels = payload["labels"]

    lines.append("# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal")
    lines.append("")
    lines.append(f"- **Tanggal Training**: {payload['generatedAt']}")
    lines.append(f"- **Model Terpilih (Macro-F1 Test Tertinggi)**: **{winner['modelName']}**")
    lines.append(
        f"- **Dataset**: {ds['deduplicatedSamples']} sampel unik ter-normalisasi "
        f"(dari {ds['totalRawSamples']} sampel mentah, {ds['numIntents']} intent, sumber sintetis terkurasi)"
    )
    lines.append(
        f"- **Skema Split**: Stratified **70% Train ({ds['splitCounts']['train']}) / "
        f"15% Validation ({ds['splitCounts']['validation']}) / 15% Test ({ds['splitCounts']['test']})** "
        f"+ **5-Fold Stratified CV** pada Train"
    )
    lines.append(
        f"- **Ambang Routing Terpilih**: `T_low = {thresh['t_low']:.2f}` (fallback), "
        f"`T_high = {thresh['t_high']:.2f}` (eksekusi langsung; di antara keduanya = `clarification`)"
    )
    lines.append("")
    lines.append("## 1. Konfigurasi Preprocessing")
    lines.append("")
    lines.append(f"- **Case Folding**: Ya (`str.lower()`)")
    lines.append(f"- **Entity Masking**: `{', '.join(prep['entityMasking'])}`")
    lines.append(f"- **Normalisasi Slang**: {prep['slangMapSize']} entri + normalisasi frasa (`di mana` -> `dimana`)")
    lines.append(
        f"- **Stopword Removal**: Selektif ({prep['selectiveStopwordsCount']} stopword netral dihapus; "
        f"{prep['protectedWordsCount']} kata tanya/negasi/domain dipertahankan)"
    )
    lines.append(f"- **Stemming**: `{prep['stemmer']}` (placeholder `__...__` dilewati)")
    lines.append(f"- **Ekstraksi Fitur**: `{prep['vectorizer']}` (tanpa char 3-gram mentah)")
    lines.append("")
    lines.append("## 2. Tabel Perbandingan 3 Model (Test Set 15% & 5-Fold CV)")
    lines.append("")
    lines.append(
        "| Model | CV Macro-F1 (Train) | Accuracy | Macro-Precision | Macro-Recall | Macro-F1 | Weighted-F1 | Latensi (ms/pesan) |"
    )
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|")
    for m in payload["comparison"]:
        mark = " **(Terpilih)**" if m["modelName"] == winner["modelName"] else ""
        lines.append(
            f"| {m['modelName']}{mark} | {m['cvMacroF1Mean']:.4f} ± {m['cvMacroF1Std']:.4f} | "
            f"{m['testAccuracy']*100:.2f}% | {m['testMacroPrecision']:.4f} | {m['testMacroRecall']:.4f} | "
            f"**{m['testMacroF1']:.4f}** | {m['testWeightedF1']:.4f} | {m['avgInferenceLatencyMs']:.4f} |"
        )
    lines.append("")
    lines.append("## 3. Metrik Per Kelas — Model Terpilih")
    lines.append("")
    lines.append("| Intent | Precision | Recall | F1-Score | Support |")
    lines.append("|---|---:|---:|---:|---:|")
    for lbl in labels:
        pm = winner["perIntent"][lbl]
        lines.append(
            f"| `{lbl}` | {pm['precision']:.4f} | {pm['recall']:.4f} | {pm['f1']:.4f} | {pm['support']} |"
        )
    lines.append("")
    lines.append("## 4. Confusion Matrix Model Terpilih (Baris = Aktual, Kolom = Prediksi)")
    lines.append("")
    short_labels = [l[:8] for l in labels]
    lines.append(f"| Aktual \\ Pred | {' | '.join(short_labels)} |")
    lines.append(f"|---|{'|'.join(['---:'] * len(short_labels))}|")
    for i, lbl in enumerate(labels):
        row_vals = " | ".join(str(v) for v in winner["confusionMatrix"][i])
        lines.append(f"| `{lbl}` | {row_vals} |")
    lines.append("")
    lines.append("## 5. Analisis Salah Klasifikasi pada Test Set")
    lines.append("")
    if winner["misclassified"]:
        for item in winner["misclassified"]:
            lines.append(
                f"- `\"{item['preprocessedText']}\"` — Aktual: `{item['actual']}`, "
                f"Prediksi: `{item['predicted']}` ({item['confidence']*100:.1f}%)"
            )
    else:
        lines.append("Tidak ada salah klasifikasi pada test set.")
    lines.append("")
    lines.append("## 6. Penentuan Ambang Routing (`T_low` & `T_high`)")
    lines.append("")
    lines.append(f"- **Alasan**: {thresh['rationale']}")
    lines.append(
        f"- **Statistik Validation Set**: "
        f"In-domain benar (N={thresh['valInDomainCorrectConf']['count']}): "
        f"min={thresh['valInDomainCorrectConf']['min']}, p10={thresh['valInDomainCorrectConf']['p10']}, "
        f"median={thresh['valInDomainCorrectConf']['median']}; "
        f"In-domain salah (N={thresh['valInDomainWrongConf']['count']}): max={thresh['valInDomainWrongConf']['max']}."
    )
    lines.append("")
    lines.append("> Catatan: Setelah evaluasi 70/15/15 selesai, pipeline pemenang dilatih ulang pada 100% dataset `backend/data/intents.json` dan disimpan ke `ml-service/artifacts/intent_pipeline.joblib` untuk penyajian FastAPI.")
    return "\n".join(lines) + "\n"


def main() -> None:
    samples, ds_stats = load_and_validate_dataset()
    X_all = [s["preprocessed"] for s in samples]
    y_all = [s["intent"] for s in samples]
    labels = sorted(set(y_all))

    # Stratified split 70 / 15 / 15
    X_train, X_temp, y_train, y_temp = train_test_split(
        X_all, y_all, test_size=0.30, stratify=y_all, random_state=RANDOM_STATE
    )
    X_val, X_test, y_val, y_test = train_test_split(
        X_temp, y_temp, test_size=0.50, stratify=y_temp, random_state=RANDOM_STATE
    )

    candidates = build_candidate_models()
    results: List[Dict[str, Any]] = []
    val_probs_by_model: Dict[str, Tuple[Pipeline, np.ndarray]] = {}

    for name, clf in candidates.items():
        summary, pipe, val_probs = evaluate_pipeline(
            name, clf, X_train, y_train, X_val, y_val, X_test, y_test, labels
        )
        results.append(summary)
        val_probs_by_model[name] = (pipe, val_probs)

    # Pilih pemenang berdasarkan Test Macro-F1 (tie-break: CV Macro-F1, lalu Val Macro-F1)
    results_sorted = sorted(
        results,
        key=lambda r: (r["testMacroF1"], r["cvMacroF1Mean"], r["valMacroF1"]),
        reverse=True,
    )
    winner_summary = results_sorted[0]
    winner_name = winner_summary["modelName"]
    winner_pipe_split, winner_val_probs = val_probs_by_model[winner_name]

    thresholds = select_thresholds_on_validation(
        y_val, winner_val_probs, winner_pipe_split.classes_
    )

    # Retrain model pemenang pada 100% dataset untuk produksi
    final_clf = build_candidate_models()[winner_name]
    final_pipeline = Pipeline([
        ("tfidf", build_vectorizer()),
        ("clf", final_clf),
    ])
    final_pipeline.fit(X_all, y_all)

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    trained_at = datetime.now(timezone.utc).isoformat()
    metadata = {
        "modelType": winner_name,
        "trainedAt": trained_at,
        "numSamples": len(samples),
        "numFeatures": int(len(final_pipeline.named_steps["tfidf"].vocabulary_)),
        "labels": labels,
        "thresholds": {
            "t_low": thresholds["t_low"],
            "t_high": thresholds["t_high"],
        },
        "testMetrics": {
            "accuracy": winner_summary["testAccuracy"],
            "macroPrecision": winner_summary["testMacroPrecision"],
            "macroRecall": winner_summary["testMacroRecall"],
            "macroF1": winner_summary["testMacroF1"],
            "weightedF1": winner_summary["testWeightedF1"],
        },
        "preprocessing": {
            "stemmer": "PySastrawi",
            "tfidf": "word_unigram_bigram_sublinear_no_char_ngram",
        },
    }

    joblib.dump(final_pipeline, PIPELINE_PATH)
    METADATA_PATH.write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")

    eval_payload = {
        "generatedAt": trained_at,
        "dataset": {
            **ds_stats,
            "splitCounts": {
                "train": len(X_train),
                "validation": len(X_val),
                "test": len(X_test),
            },
        },
        "preprocessing": {
            "entityMasking": ["__booking_code__", "__phone_number__", "__time__", "__date__"],
            "slangMapSize": len(SLANG_MAP),
            "selectiveStopwordsCount": len(SELECTIVE_STOPWORDS),
            "protectedWordsCount": len(PROTECTED_WORDS),
            "stemmer": "PySastrawi (StemmerFactory)",
            "vectorizer": "TfidfVectorizer(ngram_range=(1, 2), analyzer='word', sublinear_tf=True)",
        },
        "labels": labels,
        "comparison": results_sorted,
        "winner": winner_summary,
        "thresholds": thresholds,
    }

    REPORT_JSON_PATH.write_text(json.dumps(eval_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    REPORT_MD_PATH.write_text(build_markdown_report(eval_payload), encoding="utf-8")

    print("=== Training & Evaluasi 3 Model Selesai ===")
    print(f"Dataset : {len(samples)} sampel ({len(X_train)} train / {len(X_val)} val / {len(X_test)} test)")
    for r in results_sorted:
        print(
            f"  - {r['modelName']}: CV Macro-F1={r['cvMacroF1Mean']:.4f} | "
            f"Test Acc={r['testAccuracy']:.4f} | Test Macro-F1={r['testMacroF1']:.4f} | "
            f"Latency={r['avgInferenceLatencyMs']:.4f} ms"
        )
    print(f"Pemenang: {winner_name}")
    print(f"Ambang  : T_low={thresholds['t_low']:.2f}, T_high={thresholds['t_high']:.2f}")
    print(f"Artefak : {PIPELINE_PATH}")
    print(f"Laporan : {REPORT_MD_PATH}")


if __name__ == "__main__":
    main()
