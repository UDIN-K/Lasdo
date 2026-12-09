"""Entrypoint Appwrite Function untuk app.py (FastAPI).

Appwrite Functions menjalankan eksekusi per-request, bukan server panjang.
Baris ini meneruskan request function ke aplikasi ASGI FastAPI lewat
httpx ASGITransport, lalu mengirim balik status + JSON-nya.
"""

import os
import traceback
import urllib.parse


def _run(method, url, headers, content):
    # import ditunda supaya error impor keluar sebagai JSON, bukan
    # "runtime crashed while starting" tanpa jejak
    import asyncio

    import httpx
    from app import app as fastapi_app

    async def _call():
        transport = httpx.ASGITransport(app=fastapi_app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://appwrite-function"
        ) as client:
            return await client.request(method, url, headers=headers, content=content)

    return asyncio.run(_call())


def main(context):
    req = context.req
    method = (req.method or "GET").upper()
    path = req.path or "/"

    try:
        query = req.query or ""
        if isinstance(query, dict):
            qs = urllib.parse.urlencode(query)
        else:
            qs = str(query).lstrip("?")
        url = path + (("?" + qs) if qs else "")

        body = None
        raw = getattr(req, "body_raw", None)
        if isinstance(raw, str) and raw:
            body = raw.encode("utf-8")
        elif getattr(req, "body", None):
            body = bytes(req.body)

        headers = {"content-type": "application/json"} if body else {}

        resp = _run(method, url, headers, body)

        try:
            payload = resp.json()
        except Exception:
            payload = {"message": resp.text, "status_code": resp.status_code}

        return context.res.json(payload, resp.status_code)
    except Exception:
        return context.res.json(
            {"error": True, "trace": traceback.format_exc()}, 500
        )