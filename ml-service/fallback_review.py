"""
Skrip peninjauan log fallback chatbot (backend/logs/chatbot_fallback.jsonl).
Membaca baris JSONL termasking untuk membantu tim Gen AI memperkaya dataset mingguan
tanpa menumpuk data mentah berisiko PII di repositori.
"""

from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

DEFAULT_LOG_PATH = Path(__file__).resolve().parent.parent / "backend" / "logs" / "chatbot_fallback.jsonl"


def summarize_fallback_logs(log_path: Path, top_n: int = 10) -> int:
    if not log_path.exists():
        print(f"File log belum ditemukan: {log_path}")
        return 0

    route_counts: Counter[str] = Counter()
    intent_counts: Counter[str] = Counter()
    source_counts: Counter[str] = Counter()
    pattern_counts: Counter[str] = Counter()
    total_events = 0
    invalid_lines = 0

    with log_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            raw = line.strip()
            if not raw:
                continue
            try:
                entry = json.loads(raw)
            except json.JSONDecodeError:
                invalid_lines += 1
                continue
            total_events += 1
            route_counts[str(entry.get("route", "unknown"))] += 1
            intent_counts[str(entry.get("intent", "unknown"))] += 1
            source_counts[str(entry.get("source", "unknown"))] += 1
            normalized_msg = " ".join(str(entry.get("message", "")).lower().split())
            if normalized_msg:
                pattern_counts[normalized_msg] += 1

    print(f"=== Ringkasan Log Fallback Chatbot ({log_path}) ===")
    print(f"Total peristiwa: {total_events} (baris rusak dilewati: {invalid_lines})")
    print("\nJumlah per Route:")
    for k, v in route_counts.most_common():
        print(f"  - {k}: {v}")
    print("\nJumlah per Intent:")
    for k, v in intent_counts.most_common():
        print(f"  - {k}: {v}")
    print("\nJumlah per Source:")
    for k, v in source_counts.most_common():
        print(f"  - {k}: {v}")
    print(f"\nTop-{top_n} Pola Pesan Fallback/Klarifikasi Tersering (Termasking):")
    for idx, (msg, cnt) in enumerate(pattern_counts.most_common(top_n), start=1):
        print(f"  {idx:02d}. ({cnt}x) {msg}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Review backend/logs/chatbot_fallback.jsonl")
    parser.add_argument("--log-path", type=Path, default=DEFAULT_LOG_PATH, help="Path file JSONL log")
    parser.add_argument("--top", type=int, default=10, help="Jumlah pola pesan tersering yang ditampilkan")
    args = parser.parse_args()
    return summarize_fallback_logs(args.log_path, top_n=args.top)


if __name__ == "__main__":
    raise SystemExit(main())
