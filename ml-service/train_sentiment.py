"""
Side Quest 2: Training & 3-model comparison for Complaint Urgency Sentiment Model
Classes: rendah, sedang, tinggi (synthetic balanced dataset backend/data/sentiment_urgency.json).
Promotion gate: Test Macro-F1 >= 0.70.
"""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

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

from preprocess import SLANG_MAP, preprocess_text

ROOT_DIR = Path(__file__).resolve().parent.parent
SENTIMENT_DATA_PATH = ROOT_DIR / "backend" / "data" / "sentiment_urgency.json"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
SENTIMENT_PIPELINE_PATH = ARTIFACTS_DIR / "sentiment_pipeline.joblib"
SENTIMENT_METADATA_PATH = ARTIFACTS_DIR / "sentiment_metadata.json"
REPORTS_DIR = ROOT_DIR / "backend" / "reports"
SENTIMENT_REPORT_JSON_PATH = REPORTS_DIR / "sentiment_evaluation.json"
INTENT_REPORT_MD_PATH = REPORTS_DIR / "intent_evaluation.md"

RANDOM_STATE = 42
SENTIMENT_GATE_MIN_MACRO_F1 = 0.70


def build_sentiment_vectorizer() -> FeatureUnion:
    return FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    analyzer="word",
                    sublinear_tf=True,
                    min_df=1,
                    token_pattern=r"(?u)\b[a-z0-9_]+\b",
                ),
            ),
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


def build_candidate_models() -> Dict[str, Any]:
    return {
        "Multinomial Naive Bayes": MultinomialNB(alpha=0.3),
        "Logistic Regression (Multinomial)": LogisticRegression(
            C=3.0, max_iter=1000, solver="lbfgs", random_state=RANDOM_STATE
        ),
        "LinearSVC + CalibratedClassifierCV": CalibratedClassifierCV(
            estimator=LinearSVC(C=1.0, random_state=RANDOM_STATE),
            cv=5,
            method="sigmoid",
        ),
    }


def upsert_sentiment_section_in_md(payload: Dict[str, Any]) -> None:
    if not INTENT_REPORT_MD_PATH.exists():
        return
    md_text = INTENT_REPORT_MD_PATH.read_text(encoding="utf-8")
    marker = "\n## 10. Evaluasi Model Sentimen Urgensi Keluhan (Side Quest 2)"
    if marker in md_text:
        md_text = md_text[: md_text.index(marker)].rstrip() + "\n"

    w = payload["winner"]
    ds = payload["dataset"]
    lines: List[str] = [
        "",
        "## 10. Evaluasi Model Sentimen Urgensi Keluhan (Side Quest 2)",
        "",
        f"- **Dataset Sintetik**: {ds['totalSamples']} sampel seimbang (`rendah={ds['counts']['rendah']}`, `sedang={ds['counts']['sedang']}`, `tinggi={ds['counts']['tinggi']}`, `isSyntheticData=True`)",
        f"- **Skema Split**: Stratified 70% Train ({ds['splitCounts']['train']}) / 15% Val ({ds['splitCounts']['validation']}) / 15% Test ({ds['splitCounts']['test']}) + 5-Fold Stratified CV",
        f"- **Model Terpilih**: **{w['modelName']}** (Test Macro-F1 = **`{w['testMacroF1']:.4f}`**, Gate >= `0.7000`: **`{payload['gatePassed']}`**)",
        "",
        "| Model Sentimen | CV Macro-F1 (Train) | Accuracy (Test) | Macro-P | Macro-R | **Macro-F1 (Test)** | Latensi (ms) |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for m in payload["comparison"]:
        mark = " **(Terpilih)**" if m["modelName"] == w["modelName"] else ""
        lines.append(
            f"| {m['modelName']}{mark} | {m['cvMacroF1Mean']:.4f} ± {m['cvMacroF1Std']:.4f} | "
            f"{m['testAccuracy']*100:.2f}% | {m['testMacroPrecision']:.4f} | {m['testMacroRecall']:.4f} | "
            f"**{m['testMacroF1']:.4f}** | {m['avgInferenceLatencyMs']:.4f} |"
        )
    lines.append("")
    lines.append("### Metrik Per Kelas Sentimen — Model Terpilih (Test Set)")
    lines.append("")
    lines.append("| Kelas Urgensi | Precision | Recall | F1-Score | Support |")
    lines.append("|---|---:|---:|---:|---:|")
    for lbl in payload["labels"]:
        pm = w["perClass"][lbl]
        lines.append(
            f"| `{lbl}` | {pm['precision']:.4f} | {pm['recall']:.4f} | {pm['f1']:.4f} | {pm['support']} |"
        )
    lines.append("")
    INTENT_REPORT_MD_PATH.write_text(md_text.rstrip() + "\n" + "\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    raw = json.loads(SENTIMENT_DATA_PATH.read_text(encoding="utf-8"))
    samples = raw["samples"]
    X = [preprocess_text(s["text"]) for s in samples]
    y = [s["urgency"] for s in samples]
    labels = ["rendah", "sedang", "tinggi"]

    X_tr, X_tmp, y_tr, y_tmp = train_test_split(
        X, y, test_size=0.30, stratify=y, random_state=RANDOM_STATE
    )
    X_val, X_te, y_val, y_te = train_test_split(
        X_tmp, y_tmp, test_size=0.50, stratify=y_tmp, random_state=RANDOM_STATE
    )

    rows = []
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    for name, clf in build_candidate_models().items():
        pipe = Pipeline([("tfidf", build_sentiment_vectorizer()), ("clf", clf)])
        cv_scores = cross_val_score(pipe, X_tr, y_tr, cv=skf, scoring="f1_macro")
        pipe.fit(X_tr, y_tr)

        t0 = time.perf_counter()
        for _ in range(30):
            test_probs = pipe.predict_proba(X_te)
        lat_ms = ((time.perf_counter() - t0) / (30 * len(X_te))) * 1000.0
        preds = pipe.classes_[np.argmax(test_probs, axis=1)]

        acc = float(accuracy_score(y_te, preds))
        mp = float(precision_score(y_te, preds, average="macro", zero_division=0))
        mr = float(recall_score(y_te, preds, average="macro", zero_division=0))
        mf1 = float(f1_score(y_te, preds, average="macro", zero_division=0))
        rep = classification_report(y_te, preds, labels=labels, output_dict=True, zero_division=0)
        cm = confusion_matrix(y_te, preds, labels=labels).tolist()
        rows.append({
            "modelName": name,
            "cvMacroF1Mean": round(float(np.mean(cv_scores)), 4),
            "cvMacroF1Std": round(float(np.std(cv_scores)), 4),
            "testAccuracy": round(acc, 4),
            "testMacroPrecision": round(mp, 4),
            "testMacroRecall": round(mr, 4),
            "testMacroF1": round(mf1, 4),
            "avgInferenceLatencyMs": round(lat_ms, 4),
            "perClass": {
                lbl: {
                    "precision": round(float(rep[lbl]["precision"]), 4),
                    "recall": round(float(rep[lbl]["recall"]), 4),
                    "f1": round(float(rep[lbl]["f1-score"]), 4),
                    "support": int(rep[lbl]["support"]),
                }
                for lbl in labels
            },
            "confusionMatrix": cm,
        })

    rows_sorted = sorted(rows, key=lambda r: (r["testMacroF1"], r["cvMacroF1Mean"]), reverse=True)
    winner = rows_sorted[0]
    gate_passed = winner["testMacroF1"] >= SENTIMENT_GATE_MIN_MACRO_F1

    print("=== Perbandingan Model Sentimen Urgensi (Split Stratified 70/15/15, Seed=42) ===")
    for r in rows:
        print(
            f"  {r['modelName']}: CV={r['cvMacroF1Mean']:.4f} | Acc={r['testAccuracy']:.4f} | "
            f"Macro-F1={r['testMacroF1']:.4f} | Latency={r['avgInferenceLatencyMs']:.4f} ms"
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    trained_at = datetime.now(timezone.utc).isoformat()

    if gate_passed:
        full_pipe = Pipeline([
            ("tfidf", build_sentiment_vectorizer()),
            ("clf", build_candidate_models()[winner["modelName"]]),
        ])
        full_pipe.fit(X, y)
        joblib.dump(full_pipe, SENTIMENT_PIPELINE_PATH)
        meta = {
            "modelType": winner["modelName"],
            "trainedAt": trained_at,
            "gatePassed": True,
            "minGateMacroF1": SENTIMENT_GATE_MIN_MACRO_F1,
            "numSamples": len(X),
            "labels": labels,
            "testMetrics": {
                "accuracy": winner["testAccuracy"],
                "macroF1": winner["testMacroF1"],
                "macroPrecision": winner["testMacroPrecision"],
                "macroRecall": winner["testMacroRecall"],
            },
            "preprocessing": {"stemmer": "PySastrawi", "slangMapSize": len(SLANG_MAP)},
        }
        SENTIMENT_METADATA_PATH.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"SENTIMENT GATE LULUS ({winner['testMacroF1']:.4f} >= {SENTIMENT_GATE_MIN_MACRO_F1}) -> Artefak disimpan.")
    else:
        print(f"SENTIMENT GATE GAGAL ({winner['testMacroF1']:.4f} < {SENTIMENT_GATE_MIN_MACRO_F1}) -> Endpoint tetap nonaktif!")

    eval_payload = {
        "generatedAt": trained_at,
        "dataset": {
            "isSyntheticData": True,
            "totalSamples": len(samples),
            "counts": raw["metadata"]["counts"],
            "splitCounts": {"train": len(X_tr), "validation": len(X_val), "test": len(X_te)},
        },
        "labels": labels,
        "comparison": rows,
        "winner": winner,
        "gatePassed": gate_passed,
        "minGateMacroF1": SENTIMENT_GATE_MIN_MACRO_F1,
    }
    SENTIMENT_REPORT_JSON_PATH.write_text(json.dumps(eval_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    upsert_sentiment_section_in_md(eval_payload)
    print(f"Evaluasi sentimen disimpan ke {SENTIMENT_REPORT_JSON_PATH} dan {INTENT_REPORT_MD_PATH}")


if __name__ == "__main__":
    main()
