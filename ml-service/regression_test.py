"""
Skrip uji regresi HTTP otomatis untuk REST API Klasifikasi Intent (ml-service).
Menguji 11 kasus audit + 10 kasus di luar konteks (OOD) + 15 kasus gaya chat (slang/typo)
+ 1 kasus input kosong (HTTP 400).
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from typing import Any, Dict, List, Tuple

AUDIT_CASES: List[Tuple[str, str, str]] = [
    ("Lapangan kosong jam 19.00 malam ini?", "cek_ketersediaan", "action"),
    ("Berapa harga sewa per jam?", "tanya_harga", "faq"),
    ("Saya mau booking lapangan A besok jam 20.00", "booking", "action"),
    ("Cek status pembayaran booking LFF-2611-001", "status_pembayaran", "action"),
    ("Lapangan buka sampai jam berapa?", "tanya_lokasi_jam", "faq"),
    ("Bisa bayar pakai QRIS?", "tanya_harga", "faq"),
    ("Ramai tidak jam 18.00 nanti?", "cek_ketersediaan", "action"),
    ("Alamat lapangannya di mana?", "tanya_lokasi_jam", "faq"),
    ("Halo, selamat pagi", "sapaan", "faq"),
    ("Cuaca hari ini bagaimana?", "lainnya", "fallback"),
    ("asdfghjkl", "lainnya", "fallback"),
]

OOD_CASES: List[Tuple[str, str, str]] = [
    ("Siapa juara piala dunia 2022?", "lainnya", "fallback"),
    ("Harga bitcoin hari ini berapa?", "lainnya", "fallback"),
    ("Tolong buatkan essay tentang ekonomi makro", "lainnya", "fallback"),
    ("Rekomendasi hotel murah di Jakarta", "lainnya", "fallback"),
    ("Cara instal Windows 11 di laptop", "lainnya", "fallback"),
    ("Lirik lagu Indonesia Raya", "lainnya", "fallback"),
    ("Siapa nama rektor universitas ini?", "lainnya", "fallback"),
    ("Bagaimana cara memperbaiki kulkas rusak?", "lainnya", "fallback"),
    ("Bantu kerjakan tugas matematika integral dong", "lainnya", "fallback"),
    ("zzzzqqqq12345", "lainnya", "fallback"),
]

CHAT_STYLE_CASES: List[Tuple[str, str, str]] = [
    ("brapa duit buat nywa lpangan?", "tanya_harga", "faq"),
    ("min toiletnya bersih ga?", "tanya_fasilitas", "faq"),
    ("lapangan A msh avail ga ntar malem", "cek_ketersediaan", "action"),
    ("bs byr pke qris ga sih", "tanya_harga", "faq"),
    ("bsk jm 8 mlm msh ksng ga min?", "cek_ketersediaan", "action"),
    ("mw boking lpgn bsk mlm jm 7 donk", "booking", "action"),
    ("cek status LFF-2611-001 udh lunas blm?", "status_pembayaran", "action"),
    ("almt lpgn nya dmna ya kak?", "tanya_lokasi_jam", "faq"),
    ("smpe jm brp bukanya hari ini?", "tanya_lokasi_jam", "faq"),
    ("lpgn licin bgt sm lampunya mti sblh min", "komplain", "action"),
    ("min bs resedul jdwl bsk ke mnggu ga?", "ubah_jadwal", "action"),
    ("gajadi maen nih, mw btl boking dong", "batalkan_booking", "action"),
    ("ada musholla sm parkiran luas ga dsna?", "tanya_fasilitas", "faq"),
    ("p min, msh buka ga?", "tanya_lokasi_jam", "faq"),
    ("resep seblak kuah pedas gmn cara bikinnya", "lainnya", "fallback"),
]


def post_json(url: str, payload: Dict[str, Any]) -> Tuple[int, Dict[str, Any]]:
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            parsed = {"detail": raw}
        return exc.code, parsed


def run_group(
    base_url: str,
    group_name: str,
    cases: List[Tuple[str, str, str]],
) -> Tuple[int, int]:
    passed = 0
    total = len(cases)
    print(f"\n=== {group_name} ({total} kasus) ===")
    for idx, (text, exp_intent, exp_route) in enumerate(cases, start=1):
        status, data = post_json(f"{base_url}/classify-intent", {"message": text})
        got_intent = data.get("intent")
        got_conf = data.get("confidence", 0.0)
        got_route = data.get("route")
        ok = status == 200 and got_intent == exp_intent and got_route == exp_route
        tag = "PASS" if ok else "FAIL"
        if ok:
            passed += 1
        print(
            f"[{tag}] #{idx:02d} \"{text}\" -> intent={got_intent} (exp={exp_intent}), "
            f"conf={got_conf:.4f}, route={got_route} (exp={exp_route})"
        )
    print(f"Ringkasan {group_name}: {passed}/{total} PASS")
    return passed, total


def main() -> int:
    parser = argparse.ArgumentParser(description="Uji regresi HTTP FastAPI classify-intent")
    parser.add_argument("--url", default="http://127.0.0.1:8005", help="Base URL layanan FastAPI")
    args = parser.parse_args()
    base_url = args.url.rstrip("/")

    # Cek /health
    with urllib.request.urlopen(f"{base_url}/health", timeout=10) as resp:
        health = json.loads(resp.read().decode("utf-8"))
    print(
        f"Health OK: modelType={health.get('modelType')}, "
        f"thresholds={health.get('thresholds')}, numFeatures={health.get('numFeatures')}"
    )

    p1, t1 = run_group(base_url, "11 Kasus Audit", AUDIT_CASES)
    p2, t2 = run_group(base_url, "10 Kasus Di Luar Konteks (OOD)", OOD_CASES)
    p3, t3 = run_group(base_url, "15 Kasus Gaya Chat (Slang + Typo)", CHAT_STYLE_CASES)

    # Uji input kosong (harus HTTP 400)
    print("\n=== Kasus Input Kosong ===")
    empty_status, empty_body = post_json(f"{base_url}/classify-intent", {"message": "   "})
    empty_ok = empty_status == 400
    print(f"[{'PASS' if empty_ok else 'FAIL'}] Empty input -> HTTP {empty_status} (exp=400), body={empty_body}")

    total_passed = p1 + p2 + p3 + (1 if empty_ok else 0)
    total_cases = t1 + t2 + t3 + 1
    print(f"\nTOTAL: {total_passed}/{total_cases} PASS")
    return 0 if total_passed == total_cases else 1


if __name__ == "__main__":
    sys.exit(main())
