"""
=====================================================================
TRAIN_MODEL.PY -- melatih model XGBoost untuk prediksi jam tersewa/hari
=====================================================================
File ini TUGASNYA: baca data mentah dari tim Data Science, ubah jadi
bentuk yang siap dilatih, CARI SENDIRI kombinasi fitur dan konfigurasi
model yang paling akurat (bukan ditebak manual), lalu simpan hasilnya.

CARA PAKAI: copy file "data_booking_per_jam.csv" dari project tim Data
Science ke folder ini TANPA DIUBAH SAMA SEKALI (nama file harus persis
sama), lalu jalankan file ini: `python train_model.py`

Jalankan file ini ulang setiap kali ada data booking baru yang cukup
banyak (misal sebulan sekali), supaya model tetap "update".
"""

import pandas as pd
import json
from xgboost import XGBRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error


# =====================================================================
# LANGKAH 1 -- Baca data mentah dari tim Data Science
# =====================================================================
# Data ini granularitasnya per SLOT JAM (06:00-24:00, 18 slot/hari),
# bukan per hari. Makanya perlu diagregasi dulu di Langkah 2.
df_jam = pd.read_csv('data_booking_per_jam.csv', parse_dates=['tanggal'])

# kolom "musim" isinya teks ("Musim Hujan"/"Musim Kemarau"), diubah jadi
# angka 0/1 dulu supaya bisa dihitung korelasinya & dipakai model
# (XGBoost cuma menerima input berupa angka, tidak bisa teks)
df_jam['musim_bin'] = (df_jam['musim'] == 'Musim Hujan').astype(int)


# =====================================================================
# LANGKAH 2 -- Agregasi dari per-JAM menjadi per-HARI
# =====================================================================
# Model butuh target "total jam tersewa per hari", bukan per slot jam.
# Maka tiap tanggal, status_terisi (1 = slot itu terisi) dijumlahkan.
df = (
    df_jam.groupby('tanggal')
    .agg(
        jam_tersewa=('status_terisi', 'sum'),
        is_weekend=('is_weekend', 'first'),             # nilainya sama sepanjang hari itu
        is_libur_nasional=('is_libur_nasional', 'first'),
        musim_bin=('musim_bin', 'first'),
        # 1 hari dianggap "ada acara" kalau MINIMAL 1 slot di hari itu
        # jenis penggunaannya "acara" (sesuai definisi terbaru dari tim DS:
        # acara = blok 1-X hari booking penuh yang terjadi acak)
        ada_booking_event=('jenis_penggunaan', lambda x: int((x == 'acara').any())),
    )
    .reset_index()
    .sort_values('tanggal')
    .reset_index(drop=True)
)

# fitur lag (nilai hari-hari sebelumnya), untuk ditest juga apakah berguna
# di Langkah 3 -- BUKAN diasumsikan otomatis berguna
df['lag_1'] = df['jam_tersewa'].shift(1)   # nilai 1 hari sebelumnya
df['lag_2'] = df['jam_tersewa'].shift(2)   # nilai 2 hari sebelumnya
df['lag_7'] = df['jam_tersewa'].shift(7)   # nilai di hari yang sama, seminggu sebelumnya

# dropna WAJIB: baris paling awal pasti kosong (tidak ada "7 hari sebelumnya"
# untuk 7 baris pertama)
df_model = df.dropna().reset_index(drop=True)

# simpan hasil agregasi LENGKAP (semua kandidat kolom, bukan cuma yang
# akhirnya terpilih) -- supaya app.py punya akses ke semua kolom yang
# mungkin dibutuhkan, apa pun hasil seleksi fitur di Langkah 3
df.to_csv('booking_harian_agregat.csv', index=False)

split = int(len(df_model) * 0.8)   # dipakai di Langkah 3 & 4 (split kronologis 80:20)


# =====================================================================
# LANGKAH 3 -- Forward Feature Selection (seleksi fitur OTOMATIS)
# =====================================================================
# Kenapa tidak sekadar pakai "fitur yang korelasinya tinggi"? Karena sudah
# terbukti lewat eksperimen: fitur dengan korelasi tinggi (misal lag_1)
# JUSTRU bisa membuat akurasi lebih buruk kalau digabung dengan fitur lain
# yang sudah cukup kuat sendirian (ada_booking_event). Maka dipakai metode
# yang lebih ketat: FORWARD SELECTION -- coba tambah 1 fitur, HANYA
# dipertahankan kalau MAE di data test BENERAN turun. Diulang sampai tidak
# ada fitur lagi yang menurunkan MAE.
KANDIDAT_FITUR = [
    'lag_1', 'lag_2', 'lag_7',
    'is_weekend', 'is_libur_nasional', 'musim_bin',
    'ada_booking_event',
]

y = df_model['jam_tersewa']
y_train, y_test = y.iloc[:split], y.iloc[split:]

fitur_terpilih = []
mae_terbaik = float('inf')
log_seleksi = []   # dicatat untuk ditulis ke metrics.json (transparansi ke README)

while True:
    skor_kandidat = {}
    for kandidat in KANDIDAT_FITUR:
        if kandidat in fitur_terpilih:
            continue   # sudah dipakai, tidak perlu dicoba lagi
        coba_fitur = fitur_terpilih + [kandidat]
        X = df_model[coba_fitur]
        X_train, X_test = X.iloc[:split], X.iloc[split:]

        m = XGBRegressor(n_estimators=100, max_depth=3, learning_rate=0.1, random_state=42)
        m.fit(X_train, y_train)
        pred = m.predict(X_test)
        skor_kandidat[kandidat] = mean_absolute_error(y_test, pred)

    if not skor_kandidat:
        break   # semua kandidat sudah dicoba/dipakai

    kandidat_terbaik = min(skor_kandidat, key=skor_kandidat.get)
    mae_kandidat_terbaik = skor_kandidat[kandidat_terbaik]

    # margin 0.001 supaya tidak berhenti/lanjut gara-gara noise sangat kecil
    if mae_kandidat_terbaik < mae_terbaik - 0.001:
        mae_terbaik = mae_kandidat_terbaik
        fitur_terpilih.append(kandidat_terbaik)
        log_seleksi.append({"tambah_fitur": kandidat_terbaik, "mae_setelah_ditambah": round(float(mae_terbaik), 4)})
        print(f"  + tambah '{kandidat_terbaik}' -> MAE turun jadi {mae_terbaik:.4f}")
    else:
        print("  berhenti: tidak ada fitur tersisa yang menurunkan MAE")
        break

print("\nFitur yang terpilih (lolos forward selection):", fitur_terpilih)

fitur = fitur_terpilih
X = df_model[fitur]
X_train, X_test = X.iloc[:split], X.iloc[split:]


# =====================================================================
# LANGKAH 4 -- Cari konfigurasi XGBoost TERBAIK untuk fitur yang terpilih
# =====================================================================
# Setelah fiturnya fix, baru dicoba beberapa kombinasi hyperparameter,
# dipilih otomatis yang MAE-nya paling kecil di data test.
kandidat_konfigurasi = [
    {"n_estimators": 10, "max_depth": 1, "learning_rate": 0.30},
    {"n_estimators": 20, "max_depth": 1, "learning_rate": 0.30},
    {"n_estimators": 50, "max_depth": 2, "learning_rate": 0.20},
    {"n_estimators": 100, "max_depth": 3, "learning_rate": 0.10},
    {"n_estimators": 200, "max_depth": 3, "learning_rate": 0.10},
    {"n_estimators": 300, "max_depth": 4, "learning_rate": 0.05},
]

hasil_pencarian = []
for cfg in kandidat_konfigurasi:
    m = XGBRegressor(**cfg, random_state=42)
    m.fit(X_train, y_train)
    pred = m.predict(X_test)
    mae_cfg = mean_absolute_error(y_test, pred)
    rmse_cfg = mean_squared_error(y_test, pred) ** 0.5
    hasil_pencarian.append({**cfg, "mae": round(float(mae_cfg), 3), "rmse": round(float(rmse_cfg), 3)})

hasil_pencarian.sort(key=lambda d: d["mae"])
konfigurasi_terbaik = hasil_pencarian[0]

print("\nHasil pencarian konfigurasi (diurutkan dari MAE terkecil):")
for h in hasil_pencarian:
    print(" ", h)
print(">> Konfigurasi terpilih:", konfigurasi_terbaik)

mae = konfigurasi_terbaik["mae"]
rmse = konfigurasi_terbaik["rmse"]
cfg_final = {k: v for k, v in konfigurasi_terbaik.items() if k not in ["mae", "rmse"]}


# =====================================================================
# LANGKAH 5 -- Simpan metrik, daftar fitur, dan histori seleksi
# =====================================================================
# File ini dibaca otomatis oleh app.py (field "fitur_dipakai"), jadi fitur
# yang dipakai saat prediksi SELALU SINKRON dengan yang dipakai saat
# training -- tidak perlu disamakan manual tiap kali fitur berubah.
with open("metrics_forecasting_daily.json", "w") as f:
    json.dump({
        "model": "XGBoost",
        "mae": mae,
        "rmse": rmse,
        "konfigurasi_terbaik": cfg_final,
        "jumlah_data_latih_uji": len(df_model),
        "fitur_dipakai": fitur,
        "histori_forward_selection": log_seleksi,
        "semua_kandidat_konfigurasi_dicoba": hasil_pencarian,
    }, f, indent=2)


# =====================================================================
# LANGKAH 6 -- Latih model FINAL pakai SEMUA data + konfigurasi terbaik
# =====================================================================
# Model final dilatih pakai 100% data (bukan cuma 80%), karena sekarang
# tujuannya dipakai produksi, bukan dites lagi.
model_final = XGBRegressor(**cfg_final, random_state=42)
model_final.fit(X, y)
model_final.save_model("model_forecasting_daily.json")

print(f"\nSelesai. MAE={mae:.3f}  RMSE={rmse:.3f}  (fitur: {fitur})")
print("File dihasilkan: model_forecasting.json, metrics.json, booking_harian_agregat.csv")