#!/usr/bin/env python3
"""
=====================================================================
GENERATE_ASUMSI_BOOKING.PY
---------------------------------------------------------------------
Membuat data booking ASumsi (simulasi) untuk melatih model prediksi
keramaian, dengan pola yang dipetakan dari data historis
(data_booking_per_jam.csv tim Data Science).

Kenapa label tersendiri?
  Dataset historis memakai `sumber_data = dummy_simulasi`. Data hasil
  generator ini WAJIB memakai nilai berbeda (default `dummy_asumsi`)
  supaya tetap transparan: tidak ada satu baris pun yang diklaim
  sebagai catatan transaksi nyata UMKM.

Pola yang direplikasi (dihitung langsung dari file historis saat runtime):
  - okupansi per slot jam per kategori hari:
      WD = hari kerja biasa | L = hari libur nasional (weekday)
      WN = akhir pekan biasa | WL = akhir pekan saat libur nasional
  - musim: per bulan (bulan 5..10 = Musim Hujan, sisanya Musim Kemarau)
  - blok "acara" (gedung serbaguna): 1-5 hari penuh, semua slot terisi
  - `jumlah_booking` selalu sama dengan `status_terisi` (aturan asli
    dataset; dibiarkan identik supaya konsisten dengan file historis)

Kalender libur: SKB 3 Menteri 2026 (17 libur nasional + 8 cuti bersama)
dan 2027 (18 libur nasional + 8 cuti bersama). Untuk tahun tanpa SKB
tertanam, dipakai 5 tanggal merah tetap.

Jalankan dari folder `model/`:
  # isi gap 2026 sebelum 6 Desember (biar deret tanggal tidak bolong)
  python generate_asumsi_booking.py --start 2026-01-01 --end 2026-12-05 \
      --out data_booking_per_jam_asumsi_2026.csv

  # 1 tahun ke depan dari 6 Desember 2026
  python generate_asumsi_booking.py --start 2026-12-06 --end 2027-12-05 \
      --out data_booking_per_jam_asumsi_1tahun.csv

  # gabungan 1 file siap training (historis + semua file asumsi)
  python generate_asumsi_booking.py --start 2026-12-06 --end 2027-12-05 \
      --out data_booking_per_jam_asumsi_1tahun.csv \
      --merge data_booking_per_jam_dengan_asumsi.csv \
      --merge-with data_booking_per_jam_asumsi_2026.csv
=====================================================================
"""

import argparse
import csv
import random
import sys
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

# Urutan kolom WAJIB identik dengan data_booking_per_jam.csv tim DS.
KOLOM = [
    "tanggal", "hari", "musim", "jam_mulai", "jam_selesai", "slot_jam",
    "is_weekend", "is_libur_nasional", "jenis_penggunaan", "jumlah_booking",
    "status_terisi", "sumber_data",
]

# weekday(): Senin=0 .. Minggu=6
NAMA_HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]

# Berdasarkan data historis 2024-2025: bulan 5..10 = Musim Hujan.
BULAN_HUJAN = {5, 6, 7, 8, 9, 10}

SLOT_JAM = list(range(6, 24))  # 06:00 s/d 23:00 (tutup 24:00)

# Tanggal merah TETAP (fallback untuk tahun tanpa SKB spesifik).
LIBUR_NASIONAL_TETAP = [(1, 1), (5, 1), (6, 1), (8, 17), (12, 25)]

# Hari libur nasional & cuti bersama resmi per tahun (SKB 3 Menteri),
# format "MM-DD". Sumber: setneg.go.id / kemenkopmk.go.id / kemenag.go.id & kemnaker.go.id.
LIBUR_PER_TAHUN = {
    2026: {
        "nasional": [
            "01-01", "01-16", "02-17", "03-19", "03-21", "03-22",
            "04-03", "04-05", "05-01", "05-14", "05-27", "05-31",
            "06-01", "06-16", "08-17", "08-25", "12-25",
        ],
        "cuti_bersama": [
            "02-16", "03-18", "03-20", "03-23", "03-24",
            "05-15", "05-28", "12-24",
        ],
    },
    2027: {
        "nasional": [
            "01-01", "01-05", "02-06", "03-08", "03-10", "03-11",
            "03-26", "03-28", "05-01", "05-06", "05-17", "05-20",
            "06-01", "06-06", "08-15", "08-17", "12-25", "12-26",
        ],
        "cuti_bersama": [
            "02-05", "03-09", "03-12", "03-15", "03-25",
            "05-18", "05-19", "12-24",
        ],
    },
}

KATEGORI = ["WD", "L", "WN", "WL"]


def parse_tanggal(iso):
    y, m, d = (int(x) for x in iso.split("-"))
    return date(y, m, d)


def _tanggal_versi_himp(tahun, daftar_mmdd):
    hasil = set()
    for mmdd in daftar_mmdd:
        m, d = (int(x) for x in mmdd.split("-"))
        hasil.add((m, d))
    return hasil


def kalender_libur(tahun, cuti_prob, seed):
    """Himpunan (bulan, tanggal) libur untuk 1 tahun."""
    info = LIBUR_PER_TAHUN.get(tahun)
    if not info:
        return set(LIBUR_NASIONAL_TETAP)
    hasil = _tanggal_versi_himp(tahun, info["nasional"])
    if cuti_prob > 0:
        rng = random.Random(seed)
        for mmdd in info["cuti_bersama"]:
            if rng.random() < cuti_prob:
                m, d = (int(x) for x in mmdd.split("-"))
                hasil.add((m, d))
    return hasil


def hitung_grid_historis(path_historis):
    """Okupansi % per (kategori hari, slot jam) dari data futsal historis."""
    grid = {k: {jam: [0, 0] for jam in SLOT_JAM} for k in KATEGORI}
    with open(path_historis, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["jenis_penggunaan"] != "futsal":
                continue
            wk = row["is_weekend"] == "1"
            lb = row["is_libur_nasional"] == "1"
            k = ("WL" if wk else "L") if lb else ("WN" if wk else "WD")
            jam = int(row["slot_jam"])
            if jam not in grid[k]:
                continue
            grid[k][jam][0] += int(row["status_terisi"])
            grid[k][jam][1] += 1
    prob = {}
    for k in KATEGORI:
        prob[k] = {}
        for jam in SLOT_JAM:
            occ, n = grid[k][jam]
            # Smoothing kecil agar jam tanpa sampel tetap > 0
            prob[k][jam] = (occ + 0.25) / (n + 1.0)
    return prob


def rate_blok_acara_dari_historis(path_historis):
    """Hitung jumlah blok & distribusi durasi blok acara dari data historis."""
    hari_acara = set()
    with open(path_historis, newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["jenis_penggunaan"] == "acara":
                hari_acara.add(parse_tanggal(row["tanggal"]))
    if not hari_acara:
        return 18 / 731.0, [8, 5, 2, 3]
    urut = sorted(hari_acara)
    panjang = []
    prev = None
    for t in urut:
        if prev and (t - prev).days == 1:
            panjang[-1] += 1
        else:
            panjang.append(1)
        prev = t
    n_blok = len(panjang)
    rate = n_blok / max(1, (urut[-1] - urut[0]).days + 1)
    hist = {1: 0, 2: 0, 3: 0, 5: 0}
    for p in panjang:
        hist[p] = hist.get(p, 0) + 1
    weights = [hist.get(k, 1) for k in (1, 2, 3, 5)]
    return rate, weights


def pilih_hari_acara(rng, start, end, rate_per_hari, panjang_dist):
    """Ambil himpunan tanggal blok acara mirip pola historis."""
    n_hari = (end - start).days + 1
    n_blok = int(max(1, rng.gauss(n_hari * rate_per_hari, 1.5)))
    hasil = set()
    n_blok_dibuat = 0
    percobaan = 0
    while n_blok_dibuat < n_blok and percobaan < n_blok * 20:
        percobaan += 1
        tgl_acuan = start + timedelta(days=rng.randrange(n_hari))
        panjang = rng.choices([1, 2, 3, 5], weights=panjang_dist, k=1)[0]
        blok = [tgl_acuan + timedelta(days=i) for i in range(panjang)]
        if any(t < start or t > end or t in hasil for t in blok):
            continue
        hasil.update(blok)
        n_blok_dibuat += 1  # hitung BLOK, bukan total hari
    return hasil


def satu_baris(tgl, jam, wk, lb, jenis, status, sumber):
    return [
        tgl.isoformat(), NAMA_HARI[tgl.weekday()],
        "Musim Hujan" if tgl.month in BULAN_HUJAN else "Musim Kemarau",
        f"{jam:02d}:00", f"{jam + 1:02d}:00", jam,
        1 if wk else 0, 1 if lb else 0,
        jenis, 1 if jenis == "acara" else status, status, sumber,
    ]


def generate(args):
    here = Path(__file__).resolve().parent
    hist_path = Path(args.hist)
    if not hist_path.is_absolute():
        hist_path = here / hist_path

    if not hist_path.exists():
        print(f"ERROR: file historis tidak ditemukan: {hist_path}", file=sys.stderr)
        sys.exit(1)

    prob = hitung_grid_historis(hist_path)
    rate_blok, bobot_panjang = rate_blok_acara_dari_historis(hist_path)

    start, end = parse_tanggal(args.start), parse_tanggal(args.end)
    if end < start:
        print("ERROR: --end harus >= --start", file=sys.stderr)
        sys.exit(1)

    # Kalender libur untuk setiap tahun yang tersentuh rentang tanggal.
    libur = {}
    for tahun in range(start.year, end.year + 1):
        libur[tahun] = kalender_libur(tahun, args.cuti_prob, args.seed)

    rng = random.Random(args.seed)
    hari_acara = pilih_hari_acara(rng, start, end, rate_blok, bobot_panjang)

    baris = []
    n_futsal = n_acara = terisi = total_futsal = 0
    hari_libur = 0
    tgl = start
    while tgl <= end:
        wk = tgl.weekday() >= 5
        lb = (tgl.month, tgl.day) in libur[tgl.year]
        if lb:
            hari_libur += 1
        kategori = ("WL" if wk else "L") if lb else ("WN" if wk else "WD")

        if tgl in hari_acara:
            n_acara += 18
            for jam in SLOT_JAM:
                baris.append(satu_baris(tgl, jam, wk, lb, "acara", 1, args.sumber))
        else:
            for jam in SLOT_JAM:
                status = 1 if rng.random() < prob[kategori][jam] else 0
                n_futsal += 1
                total_futsal += 1
                terisi += status
                baris.append(satu_baris(tgl, jam, wk, lb, "futsal", status, args.sumber))
        tgl += timedelta(days=1)

    out_path = Path(args.out)
    if not out_path.is_absolute():
        out_path = here / out_path
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(KOLOM)
        w.writerows(baris)

    print(f"Selesai: {out_path}")
    print(f"  baris        : {len(baris)} ({n_futsal} futsal, {n_acara} acara)")
    print(f"  tanggal      : {start} .. {end} ({(end-start).days + 1} hari)")
    print(f"  hari libur   : {hari_libur}")
    print(f"  hari acara   : {len(hari_acara)}")
    print(f"  okupansi futsal: {100.0 * terisi / max(1, total_futsal):.2f}% (historis: 31.68%)")

    if args.merge:
        # Gabungan siap training = historis + file asumsi tambahan + file yang baru dibuat ini.
        sumber_files = [hist_path] + [
            (Path(p) if Path(p).is_absolute() else here / p)
            for p in (args.merge_with or [])
        ] + [out_path]
        gabung_files(sumber_files, args.merge, here)
    return out_path


def gabung_files(sumber_files, merge_arg, here):
    """Gabungkan historis + file asumsi -> 1 file siap training."""
    merged = Path(merge_arg)
    if not merged.is_absolute():
        merged = here / merged
    semua_baris = []
    header = None
    sudah = set()
    for p in sumber_files:
        if not p.exists():
            print(f"PERINGATAN: dilewati, tidak ditemukan: {p}", file=sys.stderr)
            continue
        with open(p, newline="", encoding="utf-8") as f:
            reader = csv.reader(f)
            header = next(reader)
            for r in reader:
                kunci = tuple(r[:1] + r[5:9])  # tanggal + slot_jam..jenis
                if kunci in sudah:
                    continue  # hindari duplikat rentang yang tumpang tindih
                sudah.add(kunci)
                semua_baris.append(r)
    if header is None:
        print("ERROR: tidak ada file sumber untuk di-merge", file=sys.stderr)
        sys.exit(1)
    semua_baris.sort(key=lambda r: (r[0], int(r[5])))
    with open(merged, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(semua_baris)
    print(f"Selesai (merge): {merged}")
    print(f"  baris total  : {len(semua_baris)} dari {len(sumber_files)} file")


def main():
    ap = argparse.ArgumentParser(
        description="Generator data booking asumsi (simulasi) untuk training model prediksi."
    )
    ap.add_argument("--hist", default="data_booking_per_jam.csv",
                    help="File CSV historis sebagai acuan pola (default: data_booking_per_jam.csv)")
    ap.add_argument("--start", required=True, help="Tanggal mulai (YYYY-MM-DD)")
    ap.add_argument("--end", required=True, help="Tanggal akhir (YYYY-MM-DD)")
    ap.add_argument("--out", required=True, help="Path file CSV output data asumsi")
    ap.add_argument("--merge", default=None,
                    help="(Opsional) Path file CSV hasil gabungan siap training")
    ap.add_argument("--merge-with", action="append", default=None, dest="merge_with",
                    help="File asumsi tambahan yang ikut di-merge (boleh diulang)")
    ap.add_argument("--seed", type=int, default=42, help="Seed RNG (default 42, reproducible)")
    ap.add_argument("--cuti-prob", type=float, default=0.5, dest="cuti_prob",
                    help="Probabilitas cuti bersama ditandai libur (default 0.5)")
    ap.add_argument("--sumber", default="dummy_asumsi",
                    help="Nilai kolom sumber_data untuk data baru (default dummy_asumsi)")
    args = ap.parse_args()
    if not 0.0 <= args.cuti_prob <= 1.0:
        print("ERROR: --cuti-prob harus 0..1", file=sys.stderr)
        sys.exit(1)
    generate(args)


if __name__ == "__main__":
    main()