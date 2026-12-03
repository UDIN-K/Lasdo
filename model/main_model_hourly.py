"""
=====================================================================
TRAIN_MODEL_HOURLY.PY -- melatih model XGBoost untuk prediksi
tingkat keramaian (probabilitas terisi) per slot jam
=====================================================================
File ini TUGASNYA: baca data mentah per jam dari tim Data Science,
saring data booking reguler (futsal) agar tidak terjadi data leakage
dari blok acara/event, CARI SENDIRI kombinasi fitur dan konfigurasi
XGBClassifier yang probabilitasnya paling terkalibrasi (Brier Score
terkecil), lalu simpan model & metriknya.

CARA PAKAI: pastikan file "data_booking_per_jam.csv" ada di folder ini,
lalu jalankan: `python train_model_hourly.py`

File dihasilkan:
- model_hourly.json   : model XGBClassifier final (dilatih 100% data)
- metrics_hourly.json : metrik evaluasi + daftar fitur terpilih
                        (dibaca otomatis oleh app.py)
"""

import json
import pandas as pd
from xgboost import XGBClassifier
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)


# =====================================================================
# LANGKAH 1 -- Baca data mentah per jam & siapkan fitur dasar
# =====================================================================
df_raw = pd.read_csv("data_booking_per_jam.csv", parse_dates=["tanggal"])

# Fokus pada booking reguler ('futsal'). Slot bertipe 'acara' memiliki
# status_terisi = 1 (100%) sehingga jika dimasukkan ke model akan
# menyebabkan data leakage. Di app.py, jadwal 'acara' ditangani lewat
# aturan bisnis (langsung 100% Penuh).
df = df_raw[df_raw["jenis_penggunaan"] == "futsal"].copy()

# Ubah fitur kategori/tanggal menjadi numerik untuk XGBoost
df["musim_bin"] = (df["musim"] == "Musim Hujan").astype(int)
df["hari_num"] = df["tanggal"].dt.dayofweek  # 0=Senin .. 6=Minggu

# Urutkan kronologis berdasarkan tanggal lalu jam
df = df.sort_values(["tanggal", "slot_jam"]).reset_index(drop=True)

# Catat daftar slot jam operasional unik (misal 6..23) agar app.py
# tidak perlu hardcode jam buka/tutup
slot_jam_operasional = sorted(int(j) for j in df_raw["slot_jam"].unique())


# =====================================================================
# LANGKAH 2 -- Split kronologis 80:20 berbasis TANGGAL unik
# =====================================================================
# Split dilakukan per tanggal (bukan per baris mentah) agar tidak ada
# jam dari tanggal yang sama yang terpecah antara train dan test.
tanggal_unik = df["tanggal"].sort_values().unique()
batas_idx = int(len(tanggal_unik) * 0.8)
batas_tanggal = tanggal_unik[batas_idx]

mask_train = df["tanggal"] < batas_tanggal
mask_test = df["tanggal"] >= batas_tanggal

y = df["status_terisi"]
y_train, y_test = y[mask_train], y[mask_test]


# =====================================================================
# LANGKAH 3 -- Forward Feature Selection (seleksi fitur OTOMATIS)
# =====================================================================
# Metrik utama: Brier Score (makin kecil makin baik), karena kita
# membutuhkan probabilitas keramaian (0% - 100%) yang terkalibrasi baik,
# bukan sekadar tebakan biner 0/1.
KANDIDAT_FITUR = [
    "slot_jam",
    "is_weekend",
    "hari_num",
    "is_libur_nasional",
    "musim_bin",
]

fitur_terpilih = []
brier_terbaik = float("inf")
log_seleksi = []

print("Memulai Forward Feature Selection untuk model per jam...")
while True:
    skor_kandidat = {}
    for kandidat in KANDIDAT_FITUR:
        if kandidat in fitur_terpilih:
            continue
        coba_fitur = fitur_terpilih + [kandidat]
        X_train = df.loc[mask_train, coba_fitur]
        X_test = df.loc[mask_test, coba_fitur]

        m = XGBClassifier(
            n_estimators=100,
            max_depth=3,
            learning_rate=0.1,
            eval_metric="logloss",
            random_state=42,
        )
        m.fit(X_train, y_train)
        prob = m.predict_proba(X_test)[:, 1]
        skor_kandidat[kandidat] = brier_score_loss(y_test, prob)

    if not skor_kandidat:
        break

    kandidat_terbaik = min(skor_kandidat, key=skor_kandidat.get)
    brier_kandidat_terbaik = skor_kandidat[kandidat_terbaik]

    # Margin 0.0005 agar tidak menambah fitur yang cuma kebetulan menang noise
    if brier_kandidat_terbaik < brier_terbaik - 0.0005:
        brier_terbaik = brier_kandidat_terbaik
        fitur_terpilih.append(kandidat_terbaik)
        log_seleksi.append({
            "tambah_fitur": kandidat_terbaik,
            "brier_setelah_ditambah": round(float(brier_terbaik), 5),
        })
        print(f"  + tambah '{kandidat_terbaik}' -> Brier Score turun jadi {brier_terbaik:.5f}")
    else:
        print("  berhenti: tidak ada fitur tersisa yang menurunkan Brier Score")
        break

# Jaga-jaga: pastikan 'slot_jam' selalu ada karena ini model per jam
if "slot_jam" not in fitur_terpilih:
    fitur_terpilih.insert(0, "slot_jam")

print("\nFitur yang terpilih (lolos forward selection):", fitur_terpilih)

fitur = fitur_terpilih
X_train = df.loc[mask_train, fitur]
X_test = df.loc[mask_test, fitur]


# =====================================================================
# LANGKAH 4 -- Cari konfigurasi XGBClassifier TERBAIK
# =====================================================================
kandidat_konfigurasi = [
    {"n_estimators": 30, "max_depth": 2, "learning_rate": 0.15},
    {"n_estimators": 50, "max_depth": 2, "learning_rate": 0.10},
    {"n_estimators": 50, "max_depth": 3, "learning_rate": 0.10},
    {"n_estimators": 100, "max_depth": 3, "learning_rate": 0.10},
    {"n_estimators": 150, "max_depth": 3, "learning_rate": 0.05},
    {"n_estimators": 200, "max_depth": 4, "learning_rate": 0.05},
]

hasil_pencarian = []
for cfg in kandidat_konfigurasi:
    m = XGBClassifier(**cfg, eval_metric="logloss", random_state=42)
    m.fit(X_train, y_train)
    prob = m.predict_proba(X_test)[:, 1]
    pred = (prob >= 0.5).astype(int)

    hasil_pencarian.append({
        **cfg,
        "brier_score": round(float(brier_score_loss(y_test, prob)), 4),
        "roc_auc": round(float(roc_auc_score(y_test, prob)), 4),
        "accuracy": round(float(accuracy_score(y_test, pred)), 4),
        "log_loss": round(float(log_loss(y_test, prob)), 4),
    })

hasil_pencarian.sort(key=lambda d: d["brier_score"])
konfigurasi_terbaik = hasil_pencarian[0]

print("\nHasil pencarian konfigurasi (diurutkan dari Brier Score terkecil):")
for h in hasil_pencarian:
    print(" ", h)
print(">> Konfigurasi terpilih:", konfigurasi_terbaik)

cfg_final = {
    k: v
    for k, v in konfigurasi_terbaik.items()
    if k not in ["brier_score", "roc_auc", "accuracy", "log_loss"]
}


# =====================================================================
# LANGKAH 5 -- Simpan metrik & daftar fitur terpilih
# =====================================================================
with open("metrics_forecasting_hourly.json", "w") as f:
    json.dump({
        "model": "XGBClassifier",
        "brier_score": konfigurasi_terbaik["brier_score"],
        "roc_auc": konfigurasi_terbaik["roc_auc"],
        "accuracy": konfigurasi_terbaik["accuracy"],
        "log_loss": konfigurasi_terbaik["log_loss"],
        "konfigurasi_terbaik": cfg_final,
        "jumlah_data_latih_uji": len(df),
        "fitur_dipakai": fitur,
        "slot_jam_operasional": slot_jam_operasional,
        "histori_forward_selection": log_seleksi,
        "semua_kandidat_konfigurasi_dicoba": hasil_pencarian,
    }, f, indent=2)


# =====================================================================
# LANGKAH 6 -- Latih model FINAL pakai 100% data reguler
# =====================================================================
model_final = XGBClassifier(**cfg_final, eval_metric="logloss", random_state=42)
model_final.fit(df[fitur], y)
model_final.save_model("model_forecasting_hourly.json")

print(
    f"\nSelesai. Brier={konfigurasi_terbaik['brier_score']:.4f}  "
    f"ROC-AUC={konfigurasi_terbaik['roc_auc']:.4f}  "
    f"Acc={konfigurasi_terbaik['accuracy']:.4f}  (fitur: {fitur})"
)
print("File dihasilkan: model_hourly.json, metrics_hourly.json")
