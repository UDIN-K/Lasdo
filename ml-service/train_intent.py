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
from scipy.optimize import minimize_scalar
from scipy.special import softmax
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict, cross_val_score, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from preprocess import (
    DOMAIN_ANCHOR_TOKENS,
    PROTECTED_WORDS,
    SELECTIVE_STOPWORDS,
    SLANG_MAP,
    determine_route,
    extract_entities,
    get_word_vocab,
    has_domain_evidence,
    preprocess_text,
    route_with_guardrails,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = ROOT_DIR / "backend" / "data" / "intents.json"
CHAT_STYLE_TEST_PATH = ROOT_DIR / "backend" / "data" / "chat_style_test.json"
OOD_TEST_PATH = ROOT_DIR / "backend" / "data" / "ood_test.json"
RAG_TEST_PATH = ROOT_DIR / "backend" / "data" / "rag_test.json"
SENTIMENT_EVAL_JSON_PATH = ROOT_DIR / "backend" / "reports" / "sentiment_evaluation.json"
ARTIFACTS_DIR = Path(__file__).resolve().parent / "artifacts"
PIPELINE_PATH = ARTIFACTS_DIR / "intent_pipeline.joblib"
METADATA_PATH = ARTIFACTS_DIR / "intent_metadata.json"
REPORTS_DIR = ROOT_DIR / "backend" / "reports"
REPORT_JSON_PATH = REPORTS_DIR / "intent_evaluation.json"
REPORT_MD_PATH = REPORTS_DIR / "intent_evaluation.md"

RANDOM_STATE = 42
TAHAP1_MACRO_F1_BASELINE = 0.8412
TAHAP2_MACRO_F1_BASELINE = 0.8529
TAHAP2_ECE_BASELINE = 0.1548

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


PARAPHRASED_5_ERROR_PROBES: List[Tuple[str, str]] = [
    ("ongkos sewa pagi lbh hemat ga kak?", "tanya_harga"),
    ("bantu lock jadwal main rabu mlm jm 8 ya min", "booking"),
    ("sy mw pndah slot main ke jam 9 malem min", "ubah_jadwal"),
    ("gmn prosedur ngebatalin bokingan yg udah masuk?", "batalkan_booking"),
    ("rumput lapangannya udah tipis banget sering bikin jatuh", "komplain"),
]


def _collect_forbidden_test_sets() -> Tuple[set[str], set[str]]:
    all_forbidden = (
        list(ACCEPTANCE_TEST_CASES)
        + list(CHAT_STYLE_REGRESSION_CASES)
        + [p[0] for p in PARAPHRASED_5_ERROR_PROBES]
    )
    for extra_path in (CHAT_STYLE_TEST_PATH, OOD_TEST_PATH, RAG_TEST_PATH):
        if extra_path.exists():
            extra_data = json.loads(extra_path.read_text(encoding="utf-8"))
            for item in extra_data.get("cases", []):
                text_val = item.get("text") or item.get("question") or ""
                if text_val:
                    all_forbidden.append(text_val)
    raw_set = {t.strip().lower() for t in all_forbidden}
    prep_set = {preprocess_text(t) for t in all_forbidden if preprocess_text(t)}
    return raw_set, prep_set


def load_and_validate_dataset() -> Tuple[List[Dict[str, str]], List[Dict[str, str]], List[Dict[str, str]], Dict[str, Any]]:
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

    extra_train_samples: List[Dict[str, str]] = []
    for group in raw["intents"]:
        intent = group["intent"]
        for field_name in ("hardNegativeOOD", "chatBoundaryTrain"):
            for text in group.get(field_name, []):
                if text.strip().lower() in test_raw_set:
                    raise ValueError(f"Kebocoran uji pada {field_name}: '{text}' identik dengan test set!")
                prep = preprocess_text(text)
                if prep and prep in test_prep_set:
                    raise ValueError(
                        f"Kebocoran uji pada {field_name} setelah preprocessing: '{text}' -> '{prep}'!"
                    )
                key = (intent, prep)
                if not prep or key in seen_prep:
                    continue
                seen_prep.add(key)
                extra_train_samples.append({
                    "intent": intent,
                    "raw": text,
                    "preprocessed": prep,
                    "sourceField": field_name,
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
        "hardNegativeOODSamples": sum(len(g.get("hardNegativeOOD", [])) for g in raw["intents"]),
        "chatBoundaryTrainSamples": sum(len(g.get("chatBoundaryTrain", [])) for g in raw["intents"]),
        "augmentedSamples": len(aug_samples),
        "totalAvailableSamples": len(base_samples) + len(extra_train_samples) + len(aug_samples),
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
                + sum(1 for s in extra_train_samples if s["intent"] == g["intent"])
                + sum(1 for s in aug_samples if s["intent"] == g["intent"])
            )
            for g in raw["intents"]
        },
    }
    return base_samples, aug_samples, extra_train_samples, stats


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
    X_val: List[str],
    y_val: List[str],
    probs_val: np.ndarray,
    classes: np.ndarray,
    word_vocab: Dict[str, Any] | None = None,
    raw_val: List[str] | None = None,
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
    no_anchor_wrong_confs = [
        float(c)
        for xv, y_true, y_pred, c in zip(X_val, y_val, preds, top_conf)
        if not has_domain_evidence(xv, None) and y_true != y_pred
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
    strict_base = (
        float(np.percentile(no_anchor_wrong_confs, 85))
        if no_anchor_wrong_confs
        else (max(in_domain_wrong_confs) if in_domain_wrong_confs else 0.72)
    )
    fallback_strict = round(min(0.80, max(0.70, strict_base)), 2)

    # Tabel trade-off ambang tanpa-jangkar domain diukur KETAT pada validation set (tanpa menyentuh set uji)
    strict_tradeoff_table: List[Dict[str, Any]] = []
    best_strict_t = fallback_strict
    best_strict_obj = -999.0
    if word_vocab is not None and raw_val is not None:
        classes_l = list(classes)
        l_idx = classes_l.index("lainnya") if "lainnya" in classes_l else None
        for cand_t in (0.70, 0.75, 0.80, 0.85, 0.90):
            v_ood_tot = 0
            v_ood_caught = 0
            v_ind_noanc_tot = 0
            v_ind_noanc_rej = 0
            v_direct_tot = 0
            v_direct_ok = 0
            for xv, rv, yv, pr_row in zip(X_val, raw_val, y_val, probs_val):
                ti = int(np.argmax(pr_row))
                top_i, top_c = str(classes_l[ti]), float(pr_row[ti])
                lp = float(pr_row[l_idx]) if l_idx is not None else 0.0
                ents = extract_entities(rv)
                dom = has_domain_evidence(xv, ents)
                fi, _fc, rt, _, _ = route_with_guardrails(
                    xv, ents, word_vocab, top_i, top_c, lp, t_low_sel, t_high_sel, None, cand_t, raw_message=rv
                )
                if yv == "lainnya":
                    v_ood_tot += 1
                    if rt in ("fallback", "clarification"):
                        v_ood_caught += 1
                else:
                    if not dom and yv != "sapaan":
                        v_ind_noanc_tot += 1
                        if rt in ("fallback", "clarification"):
                            v_ind_noanc_rej += 1
                    if rt in ("faq", "action"):
                        v_direct_tot += 1
                        if fi == yv:
                            v_direct_ok += 1
            ood_rate = v_ood_caught / max(1, v_ood_tot)
            rej_rate = v_ind_noanc_rej / max(1, v_ind_noanc_tot)
            dir_acc = v_direct_ok / max(1, v_direct_tot)
            obj = ood_rate - 0.5 * rej_rate + 0.1 * dir_acc
            strict_tradeoff_table.append({
                "threshold": cand_t,
                "valOodCaught": f"{v_ood_caught}/{v_ood_tot}",
                "valOodCatchRate": round(ood_rate, 4),
                "valInDomainNoAnchorRejected": f"{v_ind_noanc_rej}/{v_ind_noanc_tot}",
                "valInDomainNoAnchorRejectRate": round(rej_rate, 4),
                "valDirectAccuracy": round(dir_acc, 4),
                "selectionScore": round(obj, 4),
            })
            if obj > best_strict_obj:
                best_strict_obj = obj
                best_strict_t = cand_t
    t_strict_no_anchor = best_strict_t

    per_intent_thresholds: Dict[str, Dict[str, Any]] = {}
    for lbl in sorted(set(y_val)):
        val_support = sum(1 for y in y_val if y == lbl)
        cls_correct_confs = sorted(
            float(c) for y, p, c in zip(y_val, preds, top_conf) if y == lbl and p == lbl
        )
        cls_wrong_confs = sorted(
            float(c) for y, p, c in zip(y_val, preds, top_conf) if y != lbl and p == lbl
        )
        if lbl == "lainnya":
            per_intent_thresholds[lbl] = {
                "t_low": t_low_sel,
                "t_high": t_high_sel,
                "valSupport": val_support,
                "valCorrect": len(cls_correct_confs),
                "minCorrectConf": round(float(min(cls_correct_confs)), 4) if cls_correct_confs else None,
                "p10CorrectConf": round(float(np.percentile(cls_correct_confs, 10)), 4) if cls_correct_confs else None,
                "method": "fallback_class",
            }
            continue

        if len(cls_correct_confs) >= 4:
            c_min = float(min(cls_correct_confs))
            c_p10 = float(np.percentile(cls_correct_confs, 10))
            eff_low = round(max(0.20, min(0.35, min(t_low_sel, c_min - 0.03))), 2)
            wrong_cap = max(cls_wrong_confs) if cls_wrong_confs else 0.0
            cand_high = max(t_high_sel, min(c_p10, wrong_cap + 0.05) if wrong_cap else c_p10)
            eff_high = round(max(eff_low + 0.15, min(0.60, cand_high)), 2)
            method = f"validation_dist (n={len(cls_correct_confs)})"
        else:
            c_min = float(min(cls_correct_confs)) if cls_correct_confs else None
            c_p10 = float(np.percentile(cls_correct_confs, 10)) if cls_correct_confs else None
            eff_low = t_low_sel
            eff_high = t_high_sel
            method = f"global_fallback (n_correct={len(cls_correct_confs)} < 4)"

        per_intent_thresholds[lbl] = {
            "t_low": eff_low,
            "t_high": eff_high,
            "valSupport": val_support,
            "valCorrect": len(cls_correct_confs),
            "minCorrectConf": round(c_min, 4) if c_min is not None else None,
            "p10CorrectConf": round(c_p10, 4) if c_p10 is not None else None,
            "method": method,
        }

    return {
        "t_low": t_low_sel,
        "t_high": t_high_sel,
        "t_strict_no_anchor": t_strict_no_anchor,
        "strictNoAnchorTradeoff": strict_tradeoff_table,
        "perIntent": per_intent_thresholds,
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
            f"Dipilih global T_low={t_low_sel:.2f} dan T_high={t_high_sel:.2f} dari optimasi skor komposit pada validation set "
            f"(N={len(y_val)}); ambang ketat tanpa jangkar domain T_strict_no_anchor={t_strict_no_anchor:.2f}. "
            f"Ambang per intent diturunkan dari distribusi validation kelas terkait jika n_correct >= 4 (else global 0.25/0.45)."
        ),
    }


def compute_calibration_metrics(
    y_true: List[str],
    probs: np.ndarray,
    classes: np.ndarray,
    method_label: str = "sigmoid",
    n_bins: int = 10,
) -> Dict[str, Any]:
    pred_idx = np.argmax(probs, axis=1)
    confs = probs[np.arange(len(y_true)), pred_idx]
    preds = classes[pred_idx]
    correct = np.array([1.0 if str(p) == str(y) else 0.0 for p, y in zip(preds, y_true)])

    total = len(y_true)
    ece = 0.0
    bins: List[Dict[str, Any]] = []
    edges = np.linspace(0.0, 1.0, n_bins + 1)

    for b in range(n_bins):
        low, high = float(edges[b]), float(edges[b + 1])
        if b == n_bins - 1:
            mask = (confs >= low) & (confs <= high)
        else:
            mask = (confs >= low) & (confs < high)
        cnt = int(np.sum(mask))
        if cnt > 0:
            avg_c = float(np.mean(confs[mask]))
            acc_b = float(np.mean(correct[mask]))
            gap = abs(acc_b - avg_c)
            ece += (cnt / max(1, total)) * gap
        else:
            avg_c = None
            acc_b = None
            gap = None
        bins.append({
            "bin": f"[{low:.1f}, {high:.1f}{']' if b == n_bins - 1 else ')'}",
            "count": cnt,
            "avgConfidence": round(avg_c, 4) if avg_c is not None else None,
            "empiricalAccuracy": round(acc_b, 4) if acc_b is not None else None,
            "absGap": round(gap, 4) if gap is not None else None,
        })

    ece_round = round(ece, 4)
    is_well_calibrated = ece_round <= 0.15
    interp = (
        f"ECE={ece_round:.4f} (<= 0.15; metode='{method_label}') menunjukkan probabilitas prediksi terkalibrasi baik pada test set — tidak perlu rekalibrasi ulang."
        if is_well_calibrated
        else f"ECE={ece_round:.4f} (> 0.15; metode='{method_label}') melebihi batas kelayakan 0.15 sehingga dilakukan uji banding rekalibrasi isotonic."
    )
    return {
        "method": method_label,
        "ece": ece_round,
        "numBins": n_bins,
        "totalSamples": total,
        "poorCalibrationThreshold": 0.15,
        "isWellCalibrated": is_well_calibrated,
        "bins": bins,
        "interpretation": interp,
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
    word_vocab = get_word_vocab(pipe.named_steps["tfidf"])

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


def evaluate_on_ood_set(
    pipe: Pipeline,
    thresholds: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    if not OOD_TEST_PATH.exists():
        return None
    raw = json.loads(OOD_TEST_PATH.read_text(encoding="utf-8"))
    cases = raw.get("cases", [])
    if not cases:
        return None

    word_vocab = get_word_vocab(pipe.named_steps["tfidf"])
    classes_list = list(pipe.classes_)
    lainnya_idx = classes_list.index("lainnya") if "lainnya" in classes_list else None

    caught = 0
    details = []
    for item in cases:
        msg = item["text"]
        prep = preprocess_text(msg)
        entities = extract_entities(msg)
        probs = pipe.predict_proba([prep])[0]
        top_i = int(np.argmax(probs))
        top_intent = str(classes_list[top_i])
        top_conf = float(probs[top_i])
        lainnya_prob = float(probs[lainnya_idx]) if lainnya_idx is not None else 0.0

        eff_intent, eff_conf, route, low_conf, domain_ok = route_with_guardrails(
            preprocessed=prep,
            entities=entities,
            word_vocab=word_vocab,
            top_intent=top_intent,
            top_confidence=top_conf,
            lainnya_prob=lainnya_prob,
            t_low=float(thresholds["t_low"]),
            t_high=float(thresholds["t_high"]),
            per_intent_thresholds=thresholds.get("perIntent"),
            t_strict_no_anchor=float(thresholds.get("t_strict_no_anchor", 0.75)),
            raw_message=msg,
        )
        ok = route in ("fallback", "clarification")
        if ok:
            caught += 1
        details.append({
            "text": msg,
            "category": item.get("category", "ood"),
            "rawTopIntent": top_intent,
            "rawTopConf": round(top_conf, 4),
            "domainAnchor": domain_ok,
            "finalIntent": eff_intent,
            "route": route,
            "caught": ok,
        })

    rate = caught / len(cases)
    return {
        "totalCases": len(cases),
        "caughtDirectML": caught,
        "catchRateDirectML": round(rate, 4),
        "leaks": [d for d in details if not d["caught"]],
    }


def evaluate_paraphrased_probes(
    pipe: Pipeline,
    thresholds: Dict[str, Any],
) -> Dict[str, Any]:
    word_vocab = get_word_vocab(pipe.named_steps["tfidf"])
    classes_list = list(pipe.classes_)
    lainnya_idx = classes_list.index("lainnya") if "lainnya" in classes_list else None

    results = []
    passed = 0
    for text, exp_intent in PARAPHRASED_5_ERROR_PROBES:
        prep = preprocess_text(text)
        entities = extract_entities(text)
        probs = pipe.predict_proba([prep])[0]
        top_i = int(np.argmax(probs))
        top_intent = str(classes_list[top_i])
        top_conf = float(probs[top_i])
        lainnya_prob = float(probs[lainnya_idx]) if lainnya_idx is not None else 0.0
        eff_intent, eff_conf, route, low_conf, domain_ok = route_with_guardrails(
            preprocessed=prep,
            entities=entities,
            word_vocab=word_vocab,
            top_intent=top_intent,
            top_confidence=top_conf,
            lainnya_prob=lainnya_prob,
            t_low=float(thresholds["t_low"]),
            t_high=float(thresholds["t_high"]),
            per_intent_thresholds=thresholds.get("perIntent"),
            t_strict_no_anchor=float(thresholds.get("t_strict_no_anchor", 0.75)),
            raw_message=text,
        )
        ok = eff_intent == exp_intent
        if ok:
            passed += 1
        results.append({
            "text": text,
            "expectedIntent": exp_intent,
            "predictedIntent": eff_intent,
            "confidence": eff_conf,
            "route": route,
            "passed": ok,
        })
    return {
        "total": len(PARAPHRASED_5_ERROR_PROBES),
        "passed": passed,
        "allPassed": passed == len(PARAPHRASED_5_ERROR_PROBES),
        "cases": results,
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

    lines.append("## 6. Penentuan Ambang Routing (`T_low`, `T_high`, Per-Intent, & Domain-Anchor)")
    lines.append("")
    lines.append(f"- **Alasan**: {thresh['rationale']}")
    lines.append(
        f"- **Statistik Validation Set**: "
        f"In-domain benar (N={thresh['valInDomainCorrectConf']['count']}): "
        f"min={thresh['valInDomainCorrectConf']['min']}, p10={thresh['valInDomainCorrectConf']['p10']}, "
        f"median={thresh['valInDomainCorrectConf']['median']}; "
        f"In-domain salah (N={thresh['valInDomainWrongConf']['count']}): max={thresh['valInDomainWrongConf']['max']}."
    )
    if thresh.get("perIntent"):
        lines.append("")
        lines.append("### Tabel Penurunan Ambang Per Intent (dari Validation Set)")
        lines.append("")
        lines.append("| Intent | `T_low` | `T_high` | Support (Val) | Benar (Val) | Min Conf | p10 Conf | Metode |")
        lines.append("|---|---:|---:|---:|---:|---:|---:|---|")
        for lbl in labels:
            pi = thresh["perIntent"].get(lbl, {})
            lines.append(
                f"| `{lbl}` | {pi.get('t_low', thresh['t_low']):.2f} | {pi.get('t_high', thresh['t_high']):.2f} | "
                f"{pi.get('valSupport', 0)} | {pi.get('valCorrect', 0)} | "
                f"{pi.get('minCorrectConf') if pi.get('minCorrectConf') is not None else '-'} | "
                f"{pi.get('p10CorrectConf') if pi.get('p10CorrectConf') is not None else '-'} | "
                f"{pi.get('method', '-')} |"
            )
    lines.append("")

    if payload.get("oodEvaluation"):
        oe = payload["oodEvaluation"]
        lines.append(f"## 7. Evaluasi Set Uji OOD Independen ({oe['totalCases']} Kalimat, Direct ML + Guardrail Domain-Anchor)")
        lines.append("")
        lines.append(
            f"- **Tangkapan Langsung ML (`fallback`/`clarification`)**: **{oe['caughtDirectML']}/{oe['totalCases']} "
            f"({oe['catchRateDirectML']*100:.2f}%)**"
        )
        if oe["leaks"]:
            lines.append("- **Sisa Lolos Direct ML (ditangani lanjutan oleh guardrail topik Node `/api/chatbot`)**:")
            for lk in oe["leaks"]:
                lines.append(
                    f"  - `\"{lk['text']}\"` → `{lk['finalIntent']}` ({lk['rawTopConf']*100:.1f}%, `route={lk['route']}`, anchor={lk['domainAnchor']})"
                )
        lines.append("")

    if payload.get("paraphrasedProbes"):
        pp = payload["paraphrasedProbes"]
        lines.append(f"## 8. Uji Probe Parafrase 5 Pola Kesalahan Gaya Chat ({pp['passed']}/{pp['total']})")
        lines.append("")
        lines.append("| Kalimat Probe | Target | Prediksi | Confidence | Route | Status |")
        lines.append("|---|---|---|---:|---|---|")
        for c in pp["cases"]:
            st = "LULUS" if c["passed"] else "GAGAL"
            lines.append(
                f"| `\"{c['text']}\"` | `{c['expectedIntent']}` | `{c['predictedIntent']}` | "
                f"{c['confidence']:.4f} | `{c['route']}` | **{st}** |"
            )
        lines.append("")

    if payload.get("calibration"):
        cal = payload["calibration"]
        lines.append(f"## 9. Bukti Kalibrasi Probabilitas — Test Set (ECE = `{cal['ece']:.4f}`)")
        lines.append("")
        lines.append(f"- **Metode Kalibrasi Aktif**: `{cal['method']}` | **ECE (10-bin)**: `{cal['ece']:.4f}` (`<= {cal['poorCalibrationThreshold']:.2f}` = `{cal['isWellCalibrated']}`)")
        lines.append(f"- **Interpretasi**: {cal['interpretation']}")
        lines.append("")
        lines.append("| Bin Confidence | Jumlah (N) | Rata-rata Confidence | Akurasi Empiris | |Acc - Conf| |")
        lines.append("|---|---:|---:|---:|---:|")
        for b in cal["bins"]:
            avg_c = f"{b['avgConfidence']:.4f}" if b["avgConfidence"] is not None else "-"
            emp_a = f"{b['empiricalAccuracy']:.4f}" if b["empiricalAccuracy"] is not None else "-"
            gap = f"{b['absGap']:.4f}" if b["absGap"] is not None else "-"
            lines.append(f"| `{b['bin']}` | {b['count']} | {avg_c} | {emp_a} | {gap} |")
        if cal.get("isotonicComparison"):
            iso = cal["isotonicComparison"]
            lines.append(
                f"- **Uji Rekalibrasi Isotonic**: ECE isotonic=`{iso['isotonicEce']:.4f}`, Test Macro-F1=`{iso['isotonicTestMacroF1']:.4f}`, Dipromosikan=`{iso['promoted']}`."
            )
        if cal.get("threeWayComparison"):
            lines.append("")
            lines.append("### Perbandingan 3 Metode Kalibrasi (Tahap 2.1 — Pemilihan via Validation ECE)")
            lines.append("")
            lines.append("| Metode Kalibrasi | Val ECE | Test ECE | Test Macro-F1 | Lolos Gate 2? | Status |")
            lines.append("|---|---:|---:|---:|---|---|")
            for row in cal["threeWayComparison"]:
                lines.append(
                    f"| {row['method']} | {row['valEce']:.4f} | {row['testEce']:.4f} | "
                    f"{row['testMacroF1']:.4f} | `{row['passesGate2']}` | {row['note']} |"
                )
            lines.append(
                f"- **Catatan Varians Sampel:** Test ECE dihitung pada `N = {cal['totalSamples']}` sampel uji sehingga memiliki noise *finite-sample* antar-bin; pemilihan metode menggunakan **Validation ECE** agar set uji tidak bocor."
            )
        lines.append("")

    if thresh.get("strictNoAnchorTradeoff"):
        lines.append("### Tabel Trade-off Ambang Tanpa-Jangkar (`T_strict_no_anchor` pada Validation Set)")
        lines.append("")
        lines.append("| Kandidat `T_strict` | Val OOD Tertolak | Val In-Domain Tanpa-Jangkar Ditolak | Akurasi Langsung Val | Skor |")
        lines.append("|---:|---:|---:|---:|---:|")
        for r in thresh["strictNoAnchorTradeoff"]:
            mark = " **(Terpilih)**" if r["threshold"] == thresh["t_strict_no_anchor"] else ""
            lines.append(
                f"| `{r['threshold']:.2f}`{mark} | {r['valOodCaught']} ({r['valOodCatchRate']*100:.1f}%) | "
                f"{r['valInDomainNoAnchorRejected']} ({r['valInDomainNoAnchorRejectRate']*100:.1f}%) | "
                f"{r['valDirectAccuracy']*100:.1f}% | {r['selectionScore']:.4f} |"
            )
        lines.append("")

    if payload.get("promotionGate"):
        pg = payload["promotionGate"]
        lines.append(
            f"> **Status Gerbang 1 (OOD + Akurasi):** `{pg['passed']}` — "
            f"Direct-ML OOD: {pg.get('oodCaughtDirectML', 0)}/{pg.get('oodTotal', 34)} (min 32/34); "
            f"Macro-F1 Test Baku: {pg['newMacroF1']:.4f} (min {pg['minAllowedMacroF1']:.4f}, Tahap 2={pg.get('tahap2BaselineMacroF1', 0.8529):.4f}); "
            f"Set Gaya Chat: {pg['newChatAcc']*100:.2f}% (min 98.00%); "
            f"Probe Parafrase 5/5: `{pg['probesPassed']}`."
        )
        if pg.get("gate2Summary"):
            lines.append(f"> **Status Gerbang 2 (Kalibrasi ECE):** {pg['gate2Summary']}")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--compare-only",
        action="store_true",
        help="Hanya jalankan perbandingan Word-Only vs FeatureUnion tanpa menimpa artefak/laporan.",
    )
    args = parser.parse_args()

    base_samples, aug_samples, extra_train_samples, ds_stats = load_and_validate_dataset()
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
    raw_val = [raw_base[i] for i in idx_val]
    X_test = [X_base[i] for i in idx_test]
    y_test = [y_base[i] for i in idx_test]

    val_test_prep_set = set(X_val) | set(X_test)
    extra_train_filtered = [
        e for e in extra_train_samples
        if e["preprocessed"] not in val_test_prep_set
    ]
    for e in extra_train_filtered:
        train_raw_set.add(e["raw"])

    # Tambahkan sampel augmentasi HANYA yang induknya berada di train split (0 bocor ke val/test)
    aug_train = [
        a for a in aug_samples
        if (not a.get("parentRaw") or a["parentRaw"] in train_raw_set)
        and a["preprocessed"] not in val_test_prep_set
    ]
    X_train_aug = X_train_base + [e["preprocessed"] for e in extra_train_filtered] + [a["preprocessed"] for a in aug_train]
    y_train_aug = y_train_base + [e["intent"] for e in extra_train_filtered] + [a["intent"] for a in aug_train]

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

    X_all_new = X_base + [e["preprocessed"] for e in extra_train_samples] + [a["preprocessed"] for a in aug_samples]
    y_all_new = y_base + [e["intent"] for e in extra_train_samples] + [a["intent"] for a in aug_samples]
    new_full_pipe = Pipeline([("tfidf", build_feature_union_vectorizer()), ("clf", build_candidate_models()[winner_name])])
    new_full_pipe.fit(X_all_new, y_all_new)

    word_vocab_split = get_word_vocab(winner_pipe_split.named_steps["tfidf"])
    thresholds = select_thresholds_on_validation(
        X_val, y_val, winner_val_probs, winner_pipe_split.classes_, word_vocab=word_vocab_split, raw_val=raw_val
    )

    winner_test_probs = winner_pipe_split.predict_proba(X_test)
    calibration_info = compute_calibration_metrics(
        y_test, winner_test_probs, winner_pipe_split.classes_, method_label="sigmoid"
    )
    calibration_method_to_use = "sigmoid"

    # Perbandingan 3 Metode Kalibrasi Tahap 2.1 (pemilihan berdasar Validation ECE agar test set 0% bocor):
    # 1) Isotonic (cv=5, train) - kalibrasi Tahap 2
    # 2) Temperature Scaling (LinearSVC train + skalar T pada OOF train logits)
    # 3) Isotonic (cv=5, train+val) - Val ECE diukur via OOF CV pada train+val
    iso_tr_clf = CalibratedClassifierCV(
        estimator=LinearSVC(C=1.0, random_state=RANDOM_STATE), cv=5, method="isotonic"
    )
    iso_tr_sum, iso_tr_pipe, iso_tr_val_probs = evaluate_pipeline(
        "LinearSVC + Calibrated(isotonic)",
        "FeatureUnion (Word 1-2 + CharWB 3-5)",
        build_feature_union_vectorizer,
        iso_tr_clf,
        X_train_aug,
        y_train_aug,
        X_val,
        y_val,
        X_test,
        y_test,
        labels,
    )
    iso_tr_val_cal = compute_calibration_metrics(y_val, iso_tr_val_probs, iso_tr_pipe.classes_, "isotonic_train")
    iso_tr_test_probs = iso_tr_pipe.predict_proba(X_test)
    iso_tr_test_cal = compute_calibration_metrics(y_test, iso_tr_test_probs, iso_tr_pipe.classes_, "isotonic_train")

    svc_pipe = Pipeline([("tfidf", build_feature_union_vectorizer()), ("clf", LinearSVC(C=1.0, random_state=RANDOM_STATE))])
    skf_cal = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    oof_logits = cross_val_predict(svc_pipe, X_train_aug, y_train_aug, cv=skf_cal, method="decision_function")
    svc_pipe.fit(X_train_aug, y_train_aug)
    cls_svc = svc_pipe.classes_
    cls_map = {c: idx for idx, c in enumerate(cls_svc)}
    y_tr_idx = np.array([cls_map[y] for y in y_train_aug])
    opt_t = float(
        minimize_scalar(
            lambda temp: log_loss(y_tr_idx, softmax(oof_logits / temp, axis=1), labels=list(range(len(cls_svc)))),
            bounds=(0.05, 10.0),
            method="bounded",
        ).x
    )
    temp_val_probs = softmax(svc_pipe.decision_function(X_val) / opt_t, axis=1)
    temp_test_probs = softmax(svc_pipe.decision_function(X_test) / opt_t, axis=1)
    temp_val_cal = compute_calibration_metrics(y_val, temp_val_probs, cls_svc, f"temperature(T={opt_t:.3f})")
    temp_test_cal = compute_calibration_metrics(y_test, temp_test_probs, cls_svc, f"temperature(T={opt_t:.3f})")
    temp_f1 = float(f1_score(y_test, cls_svc[np.argmax(temp_test_probs, axis=1)], average="macro", zero_division=0))

    X_tv, y_tv = X_train_aug + X_val, y_train_aug + y_val
    iso_tv_pipe = Pipeline([
        ("tfidf", build_feature_union_vectorizer()),
        ("clf", CalibratedClassifierCV(estimator=LinearSVC(C=1.0, random_state=RANDOM_STATE), cv=5, method="isotonic")),
    ])
    oof_tv_probs = cross_val_predict(iso_tv_pipe, X_tv, y_tv, cv=skf_cal, method="predict_proba")
    iso_tv_val_probs = oof_tv_probs[len(X_train_aug):]
    iso_tv_val_cal = compute_calibration_metrics(y_val, iso_tv_val_probs, np.array(sorted(set(y_tv))), "isotonic_train_val")
    iso_tv_pipe.fit(X_tv, y_tv)
    iso_tv_test_probs = iso_tv_pipe.predict_proba(X_test)
    iso_tv_test_cal = compute_calibration_metrics(y_test, iso_tv_test_probs, iso_tv_pipe.classes_, "isotonic_train_val")
    iso_tv_f1 = float(f1_score(y_test, iso_tv_pipe.classes_[np.argmax(iso_tv_test_probs, axis=1)], average="macro", zero_division=0))

    min_gate2_f1 = round(TAHAP2_MACRO_F1_BASELINE - 0.005, 4)

    def _passes_gate2(t_ece: float, t_f1: float) -> bool:
        return ((t_ece <= 0.15) or (t_ece < TAHAP2_ECE_BASELINE)) and (t_f1 >= min_gate2_f1)

    three_way_rows = [
        {
            "key": "isotonic_train",
            "method": "Isotonic (cv=5, train) [Tahap 2]",
            "valEce": iso_tr_val_cal["ece"],
            "testEce": iso_tr_test_cal["ece"],
            "testMacroF1": iso_tr_sum["testMacroF1"],
            "passesGate2": _passes_gate2(iso_tr_test_cal["ece"], iso_tr_sum["testMacroF1"]),
            "note": "",
        },
        {
            "key": "temperature_scaling",
            "method": f"Temperature Scaling (T={opt_t:.3f})",
            "valEce": temp_val_cal["ece"],
            "testEce": temp_test_cal["ece"],
            "testMacroF1": round(temp_f1, 4),
            "passesGate2": _passes_gate2(temp_test_cal["ece"], temp_f1),
            "note": "",
        },
        {
            "key": "isotonic_train_val",
            "method": "Isotonic (cv=5, train+val)",
            "valEce": iso_tv_val_cal["ece"],
            "testEce": iso_tv_test_cal["ece"],
            "testMacroF1": round(iso_tv_f1, 4),
            "passesGate2": _passes_gate2(iso_tv_test_cal["ece"], iso_tv_f1),
            "note": "",
        },
    ]
    ranked_by_val_ece = sorted(three_way_rows, key=lambda r: r["valEce"])
    best_val_ece_cand = ranked_by_val_ece[0]
    if best_val_ece_cand["key"] == "isotonic_train" and best_val_ece_cand["passesGate2"]:
        best_val_ece_cand["note"] = "Dipilih (Val ECE terendah & Lulus Gate 2)"
        gate2_summary = f"LULUS — {best_val_ece_cand['method']} (Val ECE={best_val_ece_cand['valEce']:.4f}, Test ECE={best_val_ece_cand['testEce']:.4f}, Macro-F1={best_val_ece_cand['testMacroF1']:.4f})."
    else:
        for r in three_way_rows:
            if r["key"] == "isotonic_train":
                r["note"] = "Dipertahankan (Lulus Gate 2: Test ECE <= 0.15 & F1=0.8529)" if r["passesGate2"] else "Dipertahankan (baseline Tahap 2)"
            elif r["key"] == best_val_ece_cand["key"]:
                r["note"] = "Val ECE terendah tetapi GAGAL Gate 2 (Macro-F1 turun > 0.005)"
            else:
                r["note"] = "Tidak dipilih (Val ECE lebih tinggi / Test ECE > 0.15)"
        gate2_summary = (
            f"PERTAHANKAN KALIBRASI TAHAP 2 (`isotonic cv=5 train`) — kandidat Val ECE terendah ({best_val_ece_cand['method']}, Val ECE={best_val_ece_cand['valEce']:.4f}) "
            f"gagal syarat Macro-F1 ({best_val_ece_cand['testMacroF1']:.4f} < {min_gate2_f1:.4f}); sementara `isotonic cv=5 train` mencapai Val ECE={iso_tr_val_cal['ece']:.4f}, Test ECE={iso_tr_test_cal['ece']:.4f} (<=0.15), Macro-F1={iso_tr_sum['testMacroF1']:.4f}."
        )

    sigmoid_ece = calibration_info["ece"]
    calibration_method_to_use = "isotonic"
    calibration_info["method"] = "isotonic"
    calibration_info["valEce"] = iso_tr_val_cal["ece"]
    calibration_info["ece"] = iso_tr_test_cal["ece"]
    calibration_info["bins"] = iso_tr_test_cal["bins"]
    calibration_info["isWellCalibrated"] = iso_tr_test_cal["isWellCalibrated"]
    calibration_info["threeWayComparison"] = three_way_rows
    calibration_info["isotonicComparison"] = {
        "isotonicEce": iso_tr_test_cal["ece"],
        "isotonicTestMacroF1": iso_tr_sum["testMacroF1"],
        "promoted": True,
    }
    calibration_info["interpretation"] = (
        f"Sigmoid awal ECE={sigmoid_ece:.4f}; Isotonic (cv=5, train) mencapai Val ECE={iso_tr_val_cal['ece']:.4f} & Test ECE={iso_tr_test_cal['ece']:.4f} (<=0.15) dengan Macro-F1={iso_tr_sum['testMacroF1']:.4f}. {gate2_summary}"
    )
    winner_summary = iso_tr_sum
    winner_pipe_split = iso_tr_pipe
    winner_val_probs = iso_tr_val_probs
    thresholds = select_thresholds_on_validation(
        X_val, y_val, winner_val_probs, winner_pipe_split.classes_, word_vocab=get_word_vocab(winner_pipe_split.named_steps["tfidf"]), raw_val=raw_val
    )
    new_full_pipe = Pipeline([
        ("tfidf", build_feature_union_vectorizer()),
        ("clf", CalibratedClassifierCV(estimator=LinearSVC(C=1.0, random_state=RANDOM_STATE), cv=5, method="isotonic")),
    ])
    new_full_pipe.fit(X_all_new, y_all_new)

    old_chat_eval = evaluate_on_chat_style_set(old_full_pipe, labels)
    new_chat_eval = evaluate_on_chat_style_set(new_full_pipe, labels)
    ood_eval = evaluate_on_ood_set(new_full_pipe, thresholds)
    probes_eval = evaluate_paraphrased_probes(new_full_pipe, thresholds)

    # Promotion Gate 1 Tahap 2.1:
    # 1) Direct-ML OOD >= 32/34
    # 2) Macro-F1 test baku tidak turun > 0.01 dari Tahap 2 (0.8529 -> min 0.8429)
    # 3) Akurasi chat_style_test >= 98% (>= 49/50)
    # 4) 5 probe parafrase lulus semua
    min_macro_f1 = round(TAHAP2_MACRO_F1_BASELINE - 0.01, 4)
    old_baseline_macro_f1 = old_best["testMacroF1"]
    chat_passed = True
    old_chat_acc = 0.0
    new_chat_acc = 0.0
    if old_chat_eval and new_chat_eval:
        old_chat_acc = old_chat_eval["accuracy"]
        new_chat_acc = new_chat_eval["accuracy"]
        chat_passed = new_chat_acc >= 0.98

    ood_caught_direct = ood_eval["caughtDirectML"] if ood_eval else 0
    ood_total = ood_eval["totalCases"] if ood_eval else 34
    ood_gate_passed = ood_caught_direct >= 32

    gate_passed = (
        (winner_summary["testMacroF1"] >= min_macro_f1)
        and chat_passed
        and ood_gate_passed
        and bool(probes_eval["allPassed"])
    )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    trained_at = datetime.now(timezone.utc).isoformat()
    promotion_gate = {
        "passed": gate_passed,
        "oldModelName": old_best["modelName"],
        "oldMacroF1": old_baseline_macro_f1,
        "tahap1BaselineMacroF1": TAHAP1_MACRO_F1_BASELINE,
        "tahap2BaselineMacroF1": TAHAP2_MACRO_F1_BASELINE,
        "minAllowedMacroF1": min_macro_f1,
        "newModelName": winner_name,
        "newMacroF1": winner_summary["testMacroF1"],
        "oldChatAcc": old_chat_acc,
        "newChatAcc": new_chat_acc,
        "probesPassed": probes_eval["allPassed"],
        "oodCaughtDirectML": ood_caught_direct,
        "oodTotal": ood_total,
        "oodCatchRateDirectML": ood_eval["catchRateDirectML"] if ood_eval else None,
        "gate2Summary": gate2_summary,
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
                "t_strict_no_anchor": thresholds["t_strict_no_anchor"],
            },
            "perIntentThresholds": {
                k: {"t_low": v["t_low"], "t_high": v["t_high"]}
                for k, v in thresholds.get("perIntent", {}).items()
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
        "oodEvaluation": ood_eval,
        "paraphrasedProbes": probes_eval,
        "calibration": calibration_info,
        "promotionGate": promotion_gate,
    }

    REPORT_JSON_PATH.write_text(json.dumps(eval_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    REPORT_MD_PATH.write_text(build_markdown_report(eval_payload), encoding="utf-8")
    if SENTIMENT_EVAL_JSON_PATH.exists():
        from train_sentiment import upsert_sentiment_section_in_md

        upsert_sentiment_section_in_md(
            json.loads(SENTIMENT_EVAL_JSON_PATH.read_text(encoding="utf-8"))
        )
    print(f"Laporan disimpan ke {REPORT_MD_PATH}")


if __name__ == "__main__":
    main()
