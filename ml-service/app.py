"""
FastAPI REST API for Lasdo Family Futsal Intent Classification.
Exposes GET /health and POST /classify-intent (intent + confidence + routing + entities).
"""

from __future__ import annotations

import json
import logging
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from preprocess import determine_route, extract_entities, preprocess_text  # noqa: E402

logger = logging.getLogger("lasdo_intent_api")

MAX_MESSAGE_LENGTH = 500

ARTIFACTS_DIR = BASE_DIR / "artifacts"
PIPELINE_PATH = ARTIFACTS_DIR / "intent_pipeline.joblib"
METADATA_PATH = ARTIFACTS_DIR / "intent_metadata.json"

if not PIPELINE_PATH.exists() or not METADATA_PATH.exists():
    raise RuntimeError(
        f"Artefak model tidak ditemukan di {ARTIFACTS_DIR}. Jalankan 'python train_intent.py' terlebih dahulu."
    )

pipeline = joblib.load(PIPELINE_PATH)
metadata: Dict[str, Any] = json.loads(METADATA_PATH.read_text(encoding="utf-8"))

T_LOW: float = float(metadata["thresholds"]["t_low"])
T_HIGH: float = float(metadata["thresholds"]["t_high"])
MODEL_TYPE: str = str(metadata["modelType"])

raw_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
allowed_origins = (
    ["*"]
    if raw_origins == "*"
    else [o.strip() for o in raw_origins.split(",") if o.strip()]
)

app = FastAPI(
    title="Lasdo Intent Classification API",
    version="1.0.0",
    description="REST API penyaji model klasifikasi maksud pesan (intent + confidence) untuk chatbot Lasdo Family Futsal.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class ClassifyIntentRequest(BaseModel):
    message: Optional[str] = None
    text: Optional[str] = None


class CandidateItem(BaseModel):
    intent: str
    confidence: float


class ClassifyIntentResponse(BaseModel):
    message: str
    intent: str
    confidence: float
    candidates: List[CandidateItem]
    route: str
    entities: Dict[str, str]
    lowConfidence: bool
    modelType: str


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, _exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=400,
        content={
            "success": False,
            "message": "Format request tidak valid. Kirim JSON dengan field \"message\" berupa string.",
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled error during intent classification: %s", exc)
    return JSONResponse(
        status_code=500,
        content={
            "success": False,
            "message": "Terjadi kesalahan internal pada layanan klasifikasi.",
        },
    )


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "lasdo-intent-api",
        "modelActive": True,
        "modelType": MODEL_TYPE,
        "trainedAt": metadata.get("trainedAt"),
        "numSamples": metadata.get("numSamples"),
        "numFeatures": metadata.get("numFeatures"),
        "labels": metadata.get("labels", []),
        "thresholds": {
            "t_low": T_LOW,
            "t_high": T_HIGH,
        },
    }


@app.post("/classify-intent", response_model=ClassifyIntentResponse)
def classify_intent(payload: ClassifyIntentRequest):
    raw_input = payload.message if payload.message is not None else payload.text
    if raw_input is None or not isinstance(raw_input, str) or not raw_input.strip():
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "message": "Parameter \"message\" tidak boleh kosong.",
            },
        )

    clean_message = raw_input.strip()
    if len(clean_message) > MAX_MESSAGE_LENGTH:
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "message": f"Panjang pesan maksimal {MAX_MESSAGE_LENGTH} karakter.",
            },
        )

    preprocessed = preprocess_text(clean_message)
    entities = extract_entities(clean_message)

    # Jika setelah preprocessing tidak ada token sama sekali (mis. hanya tanda baca "??")
    # atau tidak ada satu pun fitur di vocabulary TF-IDF, probabilitas model tidak boleh dipaksa menebak.
    vectorizer = pipeline.named_steps["tfidf"]
    if hasattr(vectorizer, "transformer_list"):
        word_vec = dict(vectorizer.transformer_list).get("word") or vectorizer.transformer_list[0][1]
        vocab = word_vec.vocabulary_
    else:
        vocab = vectorizer.vocabulary_
    tokens = [t for t in preprocessed.split(" ") if t]
    has_known_feature = any(t in vocab for t in tokens)

    probs = pipeline.predict_proba([preprocessed])[0]
    classes = pipeline.classes_
    ranked_idx = np.argsort(probs)[::-1]

    candidates = [
        {
            "intent": str(classes[idx]),
            "confidence": round(float(probs[idx]), 4),
        }
        for idx in ranked_idx[:3]
    ]

    top_intent = candidates[0]["intent"]
    top_confidence = candidates[0]["confidence"]

    if not preprocessed or not has_known_feature:
        # Tidak ada fitur vocabulary yang cocok (noise/OOD total): paksa guardrail fallback
        top_intent = "lainnya"
        top_confidence = round(
            float(probs[list(classes).index("lainnya")]) if "lainnya" in classes else 0.0,
            4,
        )
        route = "fallback"
        low_confidence = True
    else:
        route = determine_route(top_intent, top_confidence, T_LOW, T_HIGH)
        low_confidence = top_confidence < T_HIGH

    return ClassifyIntentResponse(
        message=clean_message,
        intent=top_intent,
        confidence=top_confidence,
        candidates=[CandidateItem(**c) for c in candidates],
        route=route,
        entities=entities,
        lowConfidence=low_confidence,
        modelType=MODEL_TYPE,
    )
