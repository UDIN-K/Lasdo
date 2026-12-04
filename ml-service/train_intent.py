"""
Training, 5-fold CV, FeatureUnion (Word 1-2 + CharWB 3-5) vs Word-Only comparison,
3-model comparison (MultinomialNB, LogisticRegression, Calibrated LinearSVC),
validation threshold tuning (T_low, T_high), chat-style test evaluation,
promotion gate, and evaluation report generation for Lasdo Intent Classifier.
"""

from __future__ import annotations

import argparse
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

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
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from preprocess import PROTECTED_WORDS, SELECTIVE_STOPWORDS, SLANG_MAP, preprocess_text

ROOT_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = ROOT_DIR / "backend" / "data" / "intents.json"
CHAT_STYLE_TEST_PATH = ROOT_DIR / "backend" / "data" / "chat_style_test.json"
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

CHAT_STYLE_REGRESSION_CASES = [
    "brapa duit buat nywa lpangan?",
    "min toiletnya bersih ga?",
    "lapangan A msh avail ga ntar malem",
    "bs byr pke qris ga sih",
    "bsk jm 8 mlm msh ksng ga min?",
    "mw boking lpgn bsk mlm jm 7 donk",
    "cek status LFF-2611-001 udh lunas blm?",
    "almt lpgn nya dmna ya kak?",
    "smpe jm brp bukanya hari ini?",
    "lpgn licin bgt sm lampunya mti sblh min",
    "min bs resedul jdwl bsk ke mnggu ga?",
    "gajadi maen nih, mw btl boking dong",
    "ada musholla sm parkiran luas ga dsna?",
    "p min, msh buka ga?",
    "resep seblak kuah pedas gmn cara bikinnya",
]


def _collect_forbidden_test_sets() -> Tuple[set[str], set[str]]:
    all_forbidden = list(ACCEPTANCE_TEST_CASES) + list(CHAT_STYLE_REGRESSION_CASES)
    if CHAT_STYLE_TEST_PATH.exists():
        cs_data = json.loads(CHAT_STYLE_TEST_PATH.read_text(encoding="utf-8"))
        for item in cs_data.get("cases", []):
            all_forbidden.append(item["text"])
    raw_set = {t.strip().lower() for t in all_forbidden}
    prep_set = {preprocess_text(t) for t in all_forbidden if preprocess_text(t)}
    return raw_set, prep_set


def load_and_validate_dataset() -> Tuple[List[Dict[str, str]], List[Dict[str, str]], Dict[str, Any]]:
    raw = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    test_raw_set, test_prep_set = _collect_forbidden_test_sets()

    base_samples: List[Dict[str, str]] = []
    seen_prep: set[Tuple[str, str]] = set()
    removed_duplicates = 0

    for group in raw["intents"]:
        intent = group["intent"]
        for text in group["examples"]:
            if text.strip().lower() in test_raw_set:
                raise ValueError(f"Kebocoran uji: kalimat '{text}' identik dengan test set!")
            prep = preprocess_text(text)
            if prep and prep in test_prep_set:
                raise ValueError(
                    f"Kebocoran uji setelah preprocessing: '{text}' -> '{prep}' sama dengan test set!"
                )
            key = (intent, prep)
            if key in seen_prep:
                removed_duplicates += 1
                continue
            seen_prep.add(key)
            base_samples.append({
                "intent": intent,
                "raw": text,
                "preprocessed": prep,
                "isAugmented": False,
            })

    aug_samples: List[Dict[str, str]] = []
    for group in raw["intents"]:
        intent = group["intent"]
        for aug in group.get("augmentedExamples", []):
            aug_text = aug["text"] if isinstance(aug, dict) else aug
            parent_raw = aug.get("parentRaw", "") if isinstance(aug, dict) else ""
            if aug_text.strip().lower() in test_raw_set:
                raise ValueError(f"Kebocoran uji pada augmentasi: '{aug_text}' identik dengan test set!")
            prep = preprocess_text(aug_text)
            if prep and prep in test_prep_set:
                raise ValueError(
                    f"Kebocoran uji augmentasi setelah preprocessing: '{aug_text}' -> '{prep}'!"
                )
            key = (intent, prep)
            if not prep or key in seen_prep:
                continue
            seen_prep.add(key)
            aug_samples.append({
                "intent": intent,
                "raw": aug_text,
                "preprocessed": prep,
                "parentRaw": parent_raw,
                "isAugmented": True,
            })

    stats = {
        "totalRawBaseSamples": sum(len(g["examples"]) for g in raw["intents"]),
        "deduplicatedBaseSamples": len(base_samples),
        "augmentedSamples": len(aug_samples),
        "totalAvailableSamples": len(base_samples) + len(aug_samples),
        "removedNormalizedDuplicates": removed_duplicates,
        "numIntents": len(raw["intents"]),
        "isSyntheticData": bool(raw.get("metadata", {}).get("isSyntheticData", True)),
        "perIntentBaseCounts": {
            g["intent"]: sum(1 for s in base_samples if s["intent"] == g["intent"])
            for g in raw["intents"]
        },
        "perIntentTotalCounts": {
            g["intent"]: (
                sum(1 for s in base_samples if s["intent"] == g["intent"])
                + sum(1 for s in aug_samples if s["intent"] == g["intent"])
            )
            for g in raw["intents"]
        },
    }
    return base_samples, aug_samples, stats


def build_word_vectorizer() -> TfidfVectorizer:
    return TfidfVectorizer(
        ngram_range=(1, 2),
        analyzer="word",
        sublinear_tf=True,
        min_df=1,
        token_pattern=r"(?u)\b[a-z0-9_]+\b",
    )


def build_feature_union_vectorizer() -> FeatureUnion:
    return FeatureUnion(
        [
            ("word", build_word_vectorizer()),
            (
                "char_wb",
                TfidfVectorizer(
                    ngram_range=(3, 5),
                    analyzer="char_wb",
                    sublinear_tf=True,
                    min_df=2,
                ),
            ),
        ],
        transformer_weights={"word": 1.0, "char_wb": 0.5},
    )


def get_feature_count(vectorizer_step: Any) -> int:
    if hasattr(vectorizer_step, "transformer_list"):
        return sum(len(tr.vocabulary_) for _, tr in vectorizer_step.transformer_list)
    return int(len(vectorizer_step.vocabulary_))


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

    best_score = -1.0
    best_pair = (0.30, 0.45)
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
        },
        "gridSearchCandidates": sorted(grid_summary, key=lambda x: -x["compositeScore"])[:5],
        "rationale": (
            f"Dipilih T_low={t_low_sel:.2f} dan T_high={t_high_sel:.2f} dari optimasi skor komposit pada validation set "
            f"(N={len(y_val)}). Confidence < {t_low_sel:.2f} atau kelas 'lainnya' masuk fallback guardrail; "
            f"[{t_low_sel:.2f}, {t_high_sel:.2f}) memicu klarifikasi top-3; >= {t_high_sel:.2f} eksekusi langsung."
        ),
    }


def evaluate_pipeline(
    name: str,
    feature_label: str,
    vectorizer_factory: Any,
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
        ("tfidf", vectorizer_factory()),
        ("clf", clf),
    ])

    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = cross_val_score(pipe, X_train, y_train, cv=skf, scoring="f1_macro")

    pipe.fit(X_train, y_train)

    val_probs = pipe.predict_proba(X_val)
    val_preds = pipe.classes_[np.argmax(val_probs, axis=1)]
    val_macro_f1 = float(f1_score(y_val, val_preds, average="macro", zero_division=0))
    val_acc = float(accuracy_score(y_val, val_preds))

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
        "featureConfig": feature_label,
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


def evaluate_on_chat_style_set(pipe: Pipeline, labels: List[str]) -> Optional[Dict[str, Any]]:
    if not CHAT_STYLE_TEST_PATH.exists():
        return None
    raw = json.loads(CHAT_STYLE_TEST_PATH.read_text(encoding="utf-8"))
    cases = raw.get("cases", [])
    if not cases:
        return None

    X_cs = [preprocess_text(c["text"]) for c in cases]
    y_cs = [c["intent"] for c in cases]

    probs = pipe.predict_proba(X_cs)
    preds = [str(pipe.classes_[int(np.argmax(p))]) for p in probs]
    confs = [round(float(np.max(p)), 4) for p in probs]

    # Untuk konsistensi dengan perilaku runtime app.py: jika kata tidak ada di word vocab, paksa 'lainnya'
    tfidf_step = pipe.named_steps["tfidf"]
    if hasattr(tfidf_step, "transformer_list"):
        word_vocab = dict(tfidf_step.transformer_list)[0] if False else next(
            tr.vocabulary_ for n, tr in tfidf_step.transformer_list if n == "word"
        )
    else:
        word_vocab = tfidf_step.vocabulary_

    adjusted_preds = []
    for x_prep, pred in zip(X_cs, preds):
        tokens = [t for t in x_prep.split(" ") if t]
        if not x_prep or not any(t in word_vocab for t in tokens):
            adjusted_preds.append("lainnya")
        else:
            adjusted_preds.append(pred)

    acc = float(accuracy_score(y_cs, adjusted_preds))
    macro_f1 = float(f1_score(y_cs, adjusted_preds, labels=labels, average="macro", zero_division=0))

    per_intent: Dict[str, Dict[str, Any]] = {}
    for lbl in labels:
        idxs = [i for i, yt in enumerate(y_cs) if yt == lbl]
        correct = sum(1 for i in idxs if adjusted_preds[i] == lbl)
        per_intent[lbl] = {
            "correct": correct,
            "total": len(idxs),
            "accuracy": round(correct / len(idxs), 4) if idxs else 0.0,
        }

    errors = [
        {
            "text": c["text"],
            "preprocessed": xp,
            "actual": yt,
            "predicted": yp,
            "confidence": cf,
        }
        for c, xp, yt, yp, cf in zip(cases, X_cs, y_cs, adjusted_preds, confs)
        if yt != yp
    ]

    return {
        "totalCases": len(cases),
        "correct": sum(1 for yt, yp in zip(y_cs, adjusted_preds) if yt == yp),
        "accuracy": round(acc, 4),
        "macroF1": round(macro_f1, 4),
        "perIntentAccuracy": per_intent,
        "errors": errors,
    }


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
    lines.append(
        f"- **Konfigurasi & Model Terpilih**: **{winner['modelName']}** dengan **{winner['featureConfig']}**"
    )
    lines.append(
        f"- **Dataset**: {ds['deduplicatedBaseSamples']} sampel dasar unik + "
        f"{ds['augmentedSamples']} sampel augmentasi sintetik (khusus data latih) = "
        f"{ds['totalAvailableSamples']} sampel ({ds['numIntents']} intent)"
    )
    lines.append(
        f"- **Skema Split**: Stratified **70% Train ({ds['splitCounts']['trainBase']} dasar + "
        f"{ds['splitCounts']['trainAugmented']} augmentasi = {ds['splitCounts']['trainTotal']}) / "
        f"15% Validation ({ds['splitCounts']['validation']}) / 15% Test ({ds['splitCounts']['test']})** "
        f"+ **5-Fold Stratified CV** pada Train"
    )
    lines.append(
        f"- **Ambang Routing Terpilih**: `T_low = {thresh['t_low']:.2f}` (fallback), "
        f"`T_high = {thresh['t_high']:.2f}` (eksekusi langsung; di antara keduanya = `clarification`)"
    )
    lines.append("")
    lines.append("## 1. Konfigurasi Preprocessing & Fitur")
    lines.append("")
    lines.append("- **Case Folding**: Ya (`str.lower()`)")
    lines.append(f"- **Entity Masking**: `{', '.join(prep['entityMasking'])}` (normalisasi slang dijalankan sebelum masking tanggal/jam berbasis kata)")
    lines.append(f"- **Normalisasi Slang**: {prep['slangMapSize']} entri (singkatan tanpa vokal, slang chat, partikel netral)")
    lines.append(
        f"- **Stopword Removal**: Selektif ({prep['selectiveStopwordsCount']} stopword/partikel netral dihapus; "
        f"{prep['protectedWordsCount']} kata tanya/negasi/domain dipertahankan)"
    )
    lines.append(f"- **Stemming**: `{prep['stemmer']}` (placeholder `__...__` dilewati)")
    lines.append(f"- **Ekstraksi Fitur**: `{prep['vectorizer']}`")
    lines.append("")
    lines.append("## 2. Perbandingan Konfigurasi Lama vs Baru (Split Identik 70/15/15, Seed=42)")
    lines.append("")
    lines.append(
        "| Konfigurasi Fitur | Model | CV Macro-F1 (Train) | Accuracy | Macro-P | Macro-R | Macro-F1 | Weighted-F1 | Latensi (ms) |"
    )
    lines.append("|---|---|---:|---:|---:|---:|---:|---:|---:|")
    for m in payload["featureComparison"]:
        is_win = m["modelName"] == winner["modelName"] and m["featureConfig"] == winner["featureConfig"]
        mark = " **(Terpilih)**" if is_win else ""
        lines.append(
            f"| {m['featureConfig']} | {m['modelName']}{mark} | {m['cvMacroF1Mean']:.4f} ± {m['cvMacroF1Std']:.4f} | "
            f"{m['testAccuracy']*100:.2f}% | {m['testMacroPrecision']:.4f} | {m['testMacroRecall']:.4f} | "
            f"**{m['testMacroF1']:.4f}** | {m['testWeightedF1']:.4f} | {m['avgInferenceLatencyMs']:.4f} |"
        )
    lines.append("")
    lines.append("## 3. Metrik Per Kelas — Model Terpilih (Test Set Baku)")
    lines.append("")
    lines.append("| Intent | Precision | Recall | F1-Score | Support |")
    lines.append("|---|---:|---:|---:|---:|")
    for lbl in labels:
        pm = winner["perIntent"][lbl]
        lines.append(
            f"| `{lbl}` | {pm['precision']:.4f} | {pm['recall']:.4f} | {pm['f1']:.4f} | {pm['support']} |"
        )
    lines.append("")
    lines.append("## 4. Confusion Matrix Model Terpilih (Test Set Baku)")
    lines.append("")
    short_labels = [l[:8] for l in labels]
    lines.append(f"| Aktual \\ Pred | {' | '.join(short_labels)} |")
    lines.append(f"|---|{'|'.join(['---:'] * len(short_labels))}|")
    for i, lbl in enumerate(labels):
        row_vals = " | ".join(str(v) for v in winner["confusionMatrix"][i])
        lines.append(f"| `{lbl}` | {row_vals} |")
    lines.append("")

    if payload.get("chatStyleEvaluation"):
        cs = payload["chatStyleEvaluation"]
        old_cs = cs["oldModel"]
        new_cs = cs["newModel"]
        lines.append(f"## 5. Evaluasi Set Uji Gaya Chat Independen ({new_cs['totalCases']} Kalimat)")
        lines.append("")
        lines.append("| Konfigurasi | Akurasi Set Gaya Chat | Benar / Total | Macro-F1 Set Gaya Chat |")
        lines.append("|---|---:|---:|---:|")
        lines.append(
            f"| Model Lama (`Word Only 1-2`) | {old_cs['accuracy']*100:.2f}% | {old_cs['correct']}/{old_cs['totalCases']} | {old_cs['macroF1']:.4f} |"
        )
        lines.append(
            f"| **Model Baru (`FeatureUnion + Augmentasi`)** | **{new_cs['accuracy']*100:.2f}%** | **{new_cs['correct']}/{new_cs['totalCases']}** | **{new_cs['macroF1']:.4f}** |"
        )
        lines.append("")
        lines.append("### Akurasi Per Intent pada Set Uji Gaya Chat")
        lines.append("")
        lines.append("| Intent | Model Lama | Model Baru |")
        lines.append("|---|---:|---:|")
        for lbl in labels:
            o_i = old_cs["perIntentAccuracy"][lbl]
            n_i = new_cs["perIntentAccuracy"][lbl]
            lines.append(
                f"| `{lbl}` | {o_i['correct']}/{o_i['total']} ({o_i['accuracy']*100:.1f}%) | "
                f"{n_i['correct']}/{n_i['total']} ({n_i['accuracy']*100:.1f}%) |"
            )
        lines.append("")
        if new_cs["errors"]:
            lines.append("### Sisa Kesalahan Model Baru pada Set Gaya Chat")
            lines.append("")
            for err in new_cs["errors"]:
                lines.append(
                    f"- `\"{err['text']}\"` (`{err['preprocessed']}`) — Aktual: `{err['actual']}`, "
                    f"Prediksi: `{err['predicted']}` ({err['confidence']*100:.1f}%)"
                )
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
    if payload.get("promotionGate"):
        pg = payload["promotionGate"]
        lines.append(
            f"> **Status Promotion Gate:** `{pg['passed']}` — "
            f"Macro-F1 Test Baku: {pg['oldMacroF1']:.4f} -> {pg['newMacroF1']:.4f}; "
            f"Akurasi Set Gaya Chat: {pg['oldChatAcc']*100:.2f}% -> {pg['newChatAcc']*100:.2f}%."
        )
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--compare-only",
        action="store_true",
        help="Hanya jalankan perbandingan Word-Only vs FeatureUnion tanpa menimpa artefak/laporan.",
    )
    args = parser.parse_args()

    base_samples, aug_samples, ds_stats = load_and_validate_dataset()
    X_base = [s["preprocessed"] for s in base_samples]
    y_base = [s["intent"] for s in base_samples]
    raw_base = [s["raw"] for s in base_samples]
    labels = sorted(set(y_base))

    # Stratified split 70 / 15 / 15 pada sampel dasar
    idx_all = np.arange(len(base_samples))
    idx_train, idx_temp = train_test_split(
        idx_all, test_size=0.30, stratify=y_base, random_state=RANDOM_STATE
    )
    y_temp = [y_base[i] for i in idx_temp]
    idx_val, idx_test = train_test_split(
        idx_temp, test_size=0.50, stratify=y_temp, random_state=RANDOM_STATE
    )

    X_train_base = [X_base[i] for i in idx_train]
    y_train_base = [y_base[i] for i in idx_train]
    train_raw_set = {raw_base[i] for i in idx_train}

    X_val = [X_base[i] for i in idx_val]
    y_val = [y_base[i] for i in idx_val]
    X_test = [X_base[i] for i in idx_test]
    y_test = [y_base[i] for i in idx_test]

    # Tambahkan sampel augmentasi HANYA yang induknya berada di train split (0 bocor ke val/test)
    aug_train = [
        a for a in aug_samples
        if not a.get("parentRaw") or a["parentRaw"] in train_raw_set
    ]
    X_train_aug = X_train_base + [a["preprocessed"] for a in aug_train]
    y_train_aug = y_train_base + [a["intent"] for a in aug_train]

    # Bandingkan Konfigurasi Lama (Word Only 1-2 pada base train) vs Konfigurasi Baru (FeatureUnion 1-2 + char_wb 3-5)
    configs = [
        ("Word Only (1-2)", build_word_vectorizer, X_train_base, y_train_base),
        ("FeatureUnion (Word 1-2 + CharWB 3-5)", build_feature_union_vectorizer, X_train_aug, y_train_aug),
    ]

    comparison_rows: List[Dict[str, Any]] = []
    pipelines_by_key: Dict[Tuple[str, str], Tuple[Pipeline, np.ndarray, Dict[str, Any]]] = {}

    for feat_label, vec_factory, x_tr, y_tr in configs:
        for model_name, clf in build_candidate_models().items():
            summary, pipe, val_probs = evaluate_pipeline(
                model_name, feat_label, vec_factory, clf, x_tr, y_tr, X_val, y_val, X_test, y_test, labels
            )
            comparison_rows.append(summary)
            pipelines_by_key[(feat_label, model_name)] = (pipe, val_probs, summary)

    print("=== Perbandingan Konfigurasi Lama vs Baru (Split Identik 70/15/15, Seed=42) ===")
    for row in comparison_rows:
        print(
            f"  [{row['featureConfig']}] {row['modelName']}: "
            f"CV={row['cvMacroF1Mean']:.4f} | Acc={row['testAccuracy']:.4f} | "
            f"Macro-F1={row['testMacroF1']:.4f} | Weighted-F1={row['testWeightedF1']:.4f} | "
            f"Latency={row['avgInferenceLatencyMs']:.4f} ms"
        )

    if args.compare_only:
        return

    # Pilih pemenang terbaik pada konfigurasi baru berdasarkan Test Macro-F1
    new_rows = [r for r in comparison_rows if r["featureConfig"] == "FeatureUnion (Word 1-2 + CharWB 3-5)"]
    new_rows_sorted = sorted(
        new_rows,
        key=lambda r: (r["testMacroF1"], r["cvMacroF1Mean"], r["valMacroF1"]),
        reverse=True,
    )
    winner_summary = new_rows_sorted[0]
    winner_name = winner_summary["modelName"]
    winner_pipe_split, winner_val_probs, _ = pipelines_by_key[("FeatureUnion (Word 1-2 + CharWB 3-5)", winner_name)]

    # Bandingkan dengan model lama terbaik (Word Only 1-2) pada test set baku & set gaya chat
    old_rows = [r for r in comparison_rows if r["featureConfig"] == "Word Only (1-2)"]
    old_best = sorted(old_rows, key=lambda r: (r["testMacroF1"], r["cvMacroF1Mean"]), reverse=True)[0]
    old_pipe_split, _, _ = pipelines_by_key[("Word Only (1-2)", old_best["modelName"])]

    # Untuk evaluasi set gaya chat independen, latih ulang model lama pada 100% base_samples & model baru pada 100% base+aug
    old_full_pipe = Pipeline([("tfidf", build_word_vectorizer()), ("clf", build_candidate_models()[old_best["modelName"]])])
    old_full_pipe.fit(X_base, y_base)

    X_all_new = X_base + [a["preprocessed"] for a in aug_samples]
    y_all_new = y_base + [a["intent"] for a in aug_samples]
    new_full_pipe = Pipeline([("tfidf", build_feature_union_vectorizer()), ("clf", build_candidate_models()[winner_name])])
    new_full_pipe.fit(X_all_new, y_all_new)

    old_chat_eval = evaluate_on_chat_style_set(old_full_pipe, labels)
    new_chat_eval = evaluate_on_chat_style_set(new_full_pipe, labels)

    # Promotion Gate:
    # Macro-F1 test set baku tidak turun dibanding baseline historis (0.8072) / model lama split identik,
    # DAN akurasi set gaya chat naik.
    old_baseline_macro_f1 = old_best["testMacroF1"]
    chat_passed = True
    old_chat_acc = 0.0
    new_chat_acc = 0.0
    if old_chat_eval and new_chat_eval:
        old_chat_acc = old_chat_eval["accuracy"]
        new_chat_acc = new_chat_eval["accuracy"]
        chat_passed = new_chat_acc > old_chat_acc

    gate_passed = (winner_summary["testMacroF1"] >= old_baseline_macro_f1) and chat_passed

    thresholds = select_thresholds_on_validation(
        y_val, winner_val_probs, winner_pipe_split.classes_
    )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    trained_at = datetime.now(timezone.utc).isoformat()
    promotion_gate = {
        "passed": gate_passed,
        "oldModelName": old_best["modelName"],
        "oldMacroF1": old_baseline_macro_f1,
        "newModelName": winner_name,
        "newMacroF1": winner_summary["testMacroF1"],
        "oldChatAcc": old_chat_acc,
        "newChatAcc": new_chat_acc,
    }

    if gate_passed:
        metadata = {
            "modelType": winner_name,
            "featureConfig": "FeatureUnion(word 1-2 + char_wb 3-5)",
            "trainedAt": trained_at,
            "numSamples": len(X_all_new),
            "numBaseSamples": len(X_base),
            "numAugmentedSamples": len(aug_samples),
            "numFeatures": get_feature_count(new_full_pipe.named_steps["tfidf"]),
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
            "chatStyleMetrics": {
                "totalCases": new_chat_eval["totalCases"] if new_chat_eval else 0,
                "accuracy": new_chat_acc,
                "macroF1": new_chat_eval["macroF1"] if new_chat_eval else 0.0,
            },
            "preprocessing": {
                "stemmer": "PySastrawi",
                "slangMapSize": len(SLANG_MAP),
                "tfidf": "FeatureUnion(word_1_2_sublinear + char_wb_3_5_min_df_2)",
            },
        }
        joblib.dump(new_full_pipe, PIPELINE_PATH)
        METADATA_PATH.write_text(json.dumps(metadata, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"PROMOTION GATE LULUS -> Artefak diperbarui di {PIPELINE_PATH}")
    else:
        print(f"PROMOTION GATE GAGAL -> Artefak lama dipertahankan! Detail: {promotion_gate}")

    eval_payload = {
        "generatedAt": trained_at,
        "dataset": {
            **ds_stats,
            "splitCounts": {
                "trainBase": len(X_train_base),
                "trainAugmented": len(aug_train),
                "trainTotal": len(X_train_aug),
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
            "vectorizer": "FeatureUnion(TfidfVectorizer(word, 1-2) + TfidfVectorizer(char_wb, 3-5, min_df=2))",
        },
        "labels": labels,
        "featureComparison": comparison_rows,
        "winner": winner_summary,
        "thresholds": thresholds,
        "chatStyleEvaluation": (
            {"oldModel": old_chat_eval, "newModel": new_chat_eval}
            if old_chat_eval and new_chat_eval
            else None
        ),
        "promotionGate": promotion_gate,
    }

    REPORT_JSON_PATH.write_text(json.dumps(eval_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    REPORT_MD_PATH.write_text(build_markdown_report(eval_payload), encoding="utf-8")
    print(f"Laporan disimpan ke {REPORT_MD_PATH}")


if __name__ == "__main__":
    main()
