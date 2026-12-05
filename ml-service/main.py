"""
Entrypoint Appwrite Function (Python 3.12+) untuk Lasdo Intent & RAG ML Service.

Membungkus handler FastAPI dari app.py agar dapat dieksekusi langsung oleh
runtime Appwrite Functions melalui `def main(context):` tanpa uvicorn.
"""
import json
from typing import Any, Dict

from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from app import (
    ClassifyIntentRequest,
    classify_intent,
    classify_sentiment,
    health,
    retrieve_faq,
)

CORS_HEADERS: Dict[str, str] = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
}


def _parse_json_body(req: Any) -> Dict[str, Any]:
    # Appwrite Python SDK (>=1.x) menyediakan body_json, body_text, body_raw, atau body
    for attr in ("body_json",):
        val = getattr(req, attr, None)
        if isinstance(val, dict):
            return val

    raw = (
        getattr(req, "body_text", None)
        or getattr(req, "body_raw", None)
        or getattr(req, "body", None)
    )
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, (bytes, bytearray)):
        raw = raw.decode("utf-8", errors="replace")
    if isinstance(raw, str) and raw.strip():
        parsed = json.loads(raw)
        if isinstance(parsed, dict):
            return parsed
    return {}


def _to_appwrite_response(context: Any, result: Any, default_status: int = 200):
    if isinstance(result, JSONResponse):
        status = int(getattr(result, "status_code", default_status))
        payload = json.loads(result.body.decode("utf-8"))
        return context.res.json(payload, status, CORS_HEADERS)

    if isinstance(result, BaseModel):
        return context.res.json(result.model_dump(), default_status, CORS_HEADERS)

    if isinstance(result, dict):
        return context.res.json(result, default_status, CORS_HEADERS)

    return context.res.text(str(result), default_status, CORS_HEADERS)


def main(context: Any):
    req = context.req
    method = str(getattr(req, "method", "GET") or "GET").upper()
    raw_path = str(getattr(req, "path", "/") or "/")
    path = raw_path.rstrip("/") or "/"

    if method == "OPTIONS":
        return context.res.empty()

    try:
        if method == "GET" and path in ("/", "/health"):
            return _to_appwrite_response(context, health(), 200)

        if method == "POST" and path in ("/classify-intent", "/retrieve-faq", "/classify-sentiment"):
            try:
                body = _parse_json_body(req)
                payload = ClassifyIntentRequest(**body)
            except (json.JSONDecodeError, ValidationError, TypeError):
                return context.res.json(
                    {
                        "success": False,
                        "message": 'Format request tidak valid. Kirim JSON dengan field "message" berupa string.',
                    },
                    400,
                    CORS_HEADERS,
                )

            if path == "/classify-intent":
                return _to_appwrite_response(context, classify_intent(payload), 200)
            if path == "/retrieve-faq":
                return _to_appwrite_response(context, retrieve_faq(payload), 200)
            return _to_appwrite_response(context, classify_sentiment(payload), 200)

        return context.res.json(
            {
                "success": False,
                "message": f"Endpoint {method} {raw_path} tidak ditemukan.",
            },
            404,
            CORS_HEADERS,
        )
    except Exception as exc:
        if hasattr(context, "error"):
            context.error(f"Unhandled error: {exc}")
        return context.res.json(
            {
                "success": False,
                "message": "Terjadi kesalahan internal pada layanan klasifikasi.",
            },
            500,
            CORS_HEADERS,
        )
