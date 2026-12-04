"""
Skrip uji regresi HTTP otomatis lengkap (Tahap 1 + Tahap 2 + Side Quests) untuk FastAPI ml-service:
1. 11 kasus audit + 10 kasus OOD + 15 kasus gaya chat + 1 kasus input kosong (37 kasus)
2. 34 kasus OOD independen (backend/data/ood_test.json)
3. 14 kasus ekstraksi entitas diperkaya (Asia/Jakarta, courtHint, durationHint, rentang waktu)
4. 20 kasus RAG FAQ hit@3 (backend/data/rag_test.json) via POST /retrieve-faq
5. 6 kasus sentimen urgensi keluhan (rendah/sedang/tinggi) via POST /classify-sentiment
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

try:
    from zoneinfo import ZoneInfo

    JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
except Exception:
    JAKARTA_TZ = timezone(timedelta(hours=7))

ROOT_DIR = Path(__file__).resolve().parent.parent
OOD_TEST_PATH = ROOT_DIR / "backend" / "data" / "ood_test.json"
RAG_TEST_PATH = ROOT_DIR / "backend" / "data" / "rag_test.json"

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


def build_entity_cases() -> List[Tuple[str, Dict[str, str]]]:
    ref = datetime.now(JAKARTA_TZ)
    d0 = ref.strftime("%Y-%m-%d")
    d1 = (ref + timedelta(days=1)).strftime("%Y-%m-%d")
    d2 = (ref + timedelta(days=2)).strftime("%Y-%m-%d")
    d7 = (ref + timedelta(days=7)).strftime("%Y-%m-%d")
    days_to_sat = (5 - ref.weekday()) if ref.weekday() <= 5 else 0
    d_wknd = (ref + timedelta(days=days_to_sat)).strftime("%Y-%m-%d")

    return [
        ("mau booking lapangan A lusa jam 8 malam 2 jam", {"courtHint": "Lapangan A", "dateHint": d2, "timeHint": "20:00", "durationHint": "2 jam"}),
        ("booking lapangan B besok pagi jam 7 sejam", {"courtHint": "Lapangan B", "dateHint": d1, "timeHint": "07:00", "durationHint": "1 jam"}),
        ("pesan gedung serbaguna minggu depan 90 menit", {"courtHint": "Gedung Serbaguna", "dateHint": d7, "durationHint": "90 menit"}),
        ("lapangan C akhir pekan ini jam 19.00-21.00 kosong?", {"courtHint": "Lapangan C", "dateHint": d_wknd, "timeHint": "19:00-21:00"}),
        ("sewa lapangan A dari jam 8 sampai 10 malam besok malam", {"courtHint": "Lapangan A", "dateHint": d1, "timeHint": "20:00-22:00"}),
        ("cek lpgn B ntar malem 20:00 - 22:00", {"courtHint": "Lapangan B", "dateHint": d0, "timeHint": "20:00-22:00"}),
        ("mau sewa gedung serbaguna tanggal 2026-12-20 durasi 3 jam", {"courtHint": "Gedung Serbaguna", "dateHint": "2026-12-20", "durationHint": "3 jam"}),
        ("booking lapangan A besok siang pukul 13.30 setengah jam", {"courtHint": "Lapangan A", "dateHint": d1, "timeHint": "13:30", "durationHint": "30 menit"}),
        ("cek status pembayaran LFF-2611-001 nomor 0812-3456-7890", {"bookingCode": "LFF-2611-001", "phoneNumber": "081234567890"}),
        ("reschedule lapangan C ke minggu depan jam 9 malam", {"courtHint": "Lapangan C", "dateHint": d7, "timeHint": "21:00"}),
        ("apakah aula masih kosong weekend ini jm 16.00-18.00?", {"courtHint": "Gedung Serbaguna", "dateHint": d_wknd, "timeHint": "16:00-18:00"}),
        ("booking lpgn B hari ini jam 5 sore 1 jam", {"courtHint": "Lapangan B", "dateHint": d0, "timeHint": "17:00", "durationHint": "1 jam"}),
        ("mau main futsal lap A bsk jm 7 mlm sampai 9 mlm", {"courtHint": "Lapangan A", "dateHint": d1, "timeHint": "19:00-21:00"}),
        ("cek kode lff-2612-015 untuk lapangan B", {"bookingCode": "LFF-2612-015", "courtHint": "Lapangan B"}),
    ]


SENTIMENT_CASES: List[Tuple[str, str]] = [
    ("parah banget jadwal kami bentrok dan saya mau refund penuh sekarang!", "tinggi"),
    ("listrik mati total di tengah pertandingan, kembalikan uang kami atau saya viralkan!", "tinggi"),
    ("rumput lapangan B udah tipis, sering bikin jatuh min", "sedang"),
    ("lampu lapangan mati sebelah dan toiletnya kotor banget min", "sedang"),
    ("min saran aja nanti bangku tunggu ditambah lagi ya biar makin nyaman", "rendah"),
    ("kak kalau boleh usul musholla dikasih tambahan sajadah cadangan", "rendah"),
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


def run_group(base_url: str, group_name: str, cases: List[Tuple[str, str, str]]) -> Tuple[int, int]:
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
    parser = argparse.ArgumentParser(description="Uji regresi HTTP FastAPI Tahap 2 + Side Quests")
    parser.add_argument("--url", default="http://127.0.0.1:8001", help="Base URL layanan FastAPI")
    args = parser.parse_args()
    base_url = args.url.rstrip("/")

    with urllib.request.urlopen(f"{base_url}/health", timeout=10) as resp:
        health = json.loads(resp.read().decode("utf-8"))
    print(
        f"Health OK: modelType={health.get('modelType')}, thresholds={health.get('thresholds')}, "
        f"ragActive={health.get('ragActive')} ({health.get('ragPassagesCount')}), "
        f"sentimentActive={health.get('sentimentActive')}"
    )

    p1, t1 = run_group(base_url, "11 Kasus Audit", AUDIT_CASES)
    p2, t2 = run_group(base_url, "10 Kasus OOD Regresi (Direct ML)", OOD_CASES)
    p3, t3 = run_group(base_url, "15 Kasus Gaya Chat (Slang + Typo)", CHAT_STYLE_CASES)

    print("\n=== Kasus Input Kosong ===")
    empty_status, empty_body = post_json(f"{base_url}/classify-intent", {"message": "   "})
    empty_ok = empty_status == 400
    print(f"[{'PASS' if empty_ok else 'FAIL'}] Empty input -> HTTP {empty_status} (exp=400), body={empty_body}")

    # Uji OOD set independen (direct ML)
    ood_raw = json.loads(OOD_TEST_PATH.read_text(encoding="utf-8"))["cases"]
    ood_caught = 0
    print(f"\n=== Set OOD Independen Direct ML ({len(ood_raw)} kasus) ===")
    for idx, c in enumerate(ood_raw, start=1):
        st, d = post_json(f"{base_url}/classify-intent", {"message": c["text"]})
        caught = st == 200 and d.get("route") in ("fallback", "clarification")
        ood_caught += int(caught)
        if not caught:
            print(f"[LEAK-ML] #{idx:02d} \"{c['text']}\" -> intent={d.get('intent')} ({d.get('confidence'):.4f}) route={d.get('route')}")
    print(f"Ringkasan OOD34 Direct ML: {ood_caught}/{len(ood_raw)} tertangkap fallback/clarification ({ood_caught/len(ood_raw)*100:.1f}%)")

    # Uji entitas diperkaya (>= 12 kasus)
    ent_cases = build_entity_cases()
    ent_pass = 0
    print(f"\n=== Kasus Uji Ekstraksi Entitas ({len(ent_cases)} kasus) ===")
    for idx, (msg, exp) in enumerate(ent_cases, start=1):
        st, d = post_json(f"{base_url}/classify-intent", {"message": msg})
        got_ent = d.get("entities", {})
        ok = st == 200 and all(got_ent.get(k) == v for k, v in exp.items())
        ent_pass += int(ok)
        print(f"[{'PASS' if ok else 'FAIL'}] #{idx:02d} \"{msg}\" -> got={got_ent} (exp={exp})")
    print(f"Ringkasan Entitas: {ent_pass}/{len(ent_cases)} PASS")

    # Uji RAG hit@3
    rag_cases = json.loads(RAG_TEST_PATH.read_text(encoding="utf-8"))["cases"]
    rag_hits = 0
    print(f"\n=== Evaluasi RAG /retrieve-faq ({len(rag_cases)} pertanyaan) ===")
    for idx, c in enumerate(rag_cases, start=1):
        st, d = post_json(f"{base_url}/retrieve-faq", {"message": c["question"]})
        top3 = [p["id"] for p in d.get("topPassages", [])]
        hit = st == 200 and any(eid in top3 for eid in c["expectedPassageIds"])
        rag_hits += int(hit)
        print(f"[{'HIT' if hit else 'MISS'}] {c['id']} bestScore={d.get('bestScore', 0):.4f} top3={top3}")
    rag_rate = rag_hits / len(rag_cases)
    print(f"Ringkasan RAG hit@3: {rag_hits}/{len(rag_cases)} ({rag_rate*100:.1f}%)")

    # Uji Sentimen Urgensi Keluhan
    sent_pass = 0
    print(f"\n=== Uji Sentimen Urgensi /classify-sentiment ({len(SENTIMENT_CASES)} kasus) ===")
    for idx, (msg, exp_u) in enumerate(SENTIMENT_CASES, start=1):
        st, d = post_json(f"{base_url}/classify-sentiment", {"message": msg})
        ok = st == 200 and d.get("urgency") == exp_u
        sent_pass += int(ok)
        print(f"[{'PASS' if ok else 'FAIL'}] #{idx:02d} \"{msg[:50]}\" -> urgency={d.get('urgency')} (exp={exp_u}, conf={d.get('confidence', 0):.4f})")
    print(f"Ringkasan Sentimen: {sent_pass}/{len(SENTIMENT_CASES)} PASS")

    core_37_ok = (p1 == t1) and (p2 == t2) and (p3 == t3) and empty_ok
    all_ok = core_37_ok and (ood_caught >= int(0.85 * len(ood_raw))) and (ent_pass == len(ent_cases)) and (rag_rate >= 0.80) and (sent_pass == len(SENTIMENT_CASES))
    print(f"\nRINGKASAN KESELURUHAN: core37={p1+p2+p3+int(empty_ok)}/37 | ood34_directML={ood_caught}/{len(ood_raw)} | entities={ent_pass}/{len(ent_cases)} | rag_hit3={rag_hits}/{len(rag_cases)} | sentiment={sent_pass}/{len(SENTIMENT_CASES)}")
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
