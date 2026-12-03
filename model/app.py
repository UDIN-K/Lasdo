"""
=====================================================================
APP.PY -- Backend FastAPI (REST API)
=====================================================================
Tugasnya: "membungkus" model yang sudah dilatih (train_model.py dan
train_model_hourly.py) supaya bisa dipanggil dari website (index.html)
lewat HTTP, bukan cuma lewat Python di komputer yang sama.

VERSI DINAMIS: app.py TIDAK menulis ulang daftar fitur secara manual.
Semua fitur yang dipakai, dibaca langsung dari metrics.json (harian)
dan metrics_hourly.json (per jam) -- jadi app.py OTOMATIS menyesuaikan
diri, apa pun fitur yang akhirnya terpilih oleh model.
"""

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from xgboost import XGBClassifier, XGBRegressor
import pandas as pd
import json
from datetime import timedelta

app = FastAPI(title="Dashboard Prediksi Keramaian Lasdo Futsal")

# CORS: mengizinkan browser (index.html, dibuka di port lain lewat Live
# Server) memanggil API ini (port 8000) tanpa diblokir browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# =====================================================================
# Load model HARIAN, data historis, dan metrik -- SEKALI SAJA saat
# server nyala (supaya lebih cepat)
# =====================================================================
model = XGBRegressor()
model.load_model("model_forecasting_daily.json")

# data harian hasil agregasi (dibuat oleh train_model.py), berisi SEMUA
# kandidat kolom (bukan cuma yang akhirnya terpilih), supaya fungsi di
# bawah bisa menghitung fitur apa pun yang ternyata dibutuhkan model
df_historis = pd.read_csv("booking_harian_agregat.csv", parse_dates=["tanggal"])

with open("metrics_forecasting_daily.json") as f:
    metrik_xgboost = json.load(f)

# daftar fitur yang BENERAN dipakai model harian, dibaca otomatis
FITUR_DIPAKAI = metrik_xgboost["fitur_dipakai"]

# metrics_autoarima.json bersifat opsional: kalau belum pernah dijalankan,
# dashboard tetap bisa jalan, cuma kartu perbandingannya kosong
try:
    with open("metrics_autoarima.json") as f:
        metrik_autoarima = json.load(f)
except FileNotFoundError:
    metrik_autoarima = None

# =====================================================================
# Load model PER JAM (dibuat oleh train_model_hourly.py)
# Bersifat opsional saat startup: kalau belum pernah dilatih, endpoint
# harian tetap jalan normal dan /forecast-hourly memberi pesan jelas.
# =====================================================================
model_hourly = None
metrik_hourly = None
FITUR_HOURLY_DIPAKAI = []
SLOT_JAM_OPERASIONAL = list(range(6, 24))

try:
    with open("metrics_forecasting_hourly.json") as f:
        metrik_hourly = json.load(f)
    FITUR_HOURLY_DIPAKAI = metrik_hourly["fitur_dipakai"]
    SLOT_JAM_OPERASIONAL = metrik_hourly.get("slot_jam_operasional", list(range(6, 24)))
    model_hourly = XGBClassifier()
    model_hourly.load_model("model_forecasting_hourly.json")
except FileNotFoundError:
    model_hourly = None
    metrik_hourly = None

SEMUA_FITUR_AKTIF = set(FITUR_DIPAKAI) | set(FITUR_HOURLY_DIPAKAI)

# kalender hari libur nasional, HANYA diimpor kalau benar-benar dipakai
# oleh model harian atau model per jam
kalender_libur_id = None
if "is_libur_nasional" in SEMUA_FITUR_AKTIF:
    import holidays
    kalender_libur_id = holidays.Indonesia()

# lookup bulan -> musim, dibangun otomatis dari data historis itu sendiri
lookup_musim_per_bulan = None
if "musim_bin" in SEMUA_FITUR_AKTIF:
    df_historis["_bulan"] = df_historis["tanggal"].dt.month
    lookup_musim_per_bulan = df_historis.groupby("_bulan")["musim_bin"].agg(
        lambda x: x.mode()[0]  # musim yang paling sering muncul di bulan itu
    ).to_dict()


def hitung_fitur_eksogen_masa_depan(tanggal_berikutnya, daftar_fitur):
    """
    Menghitung nilai fitur DI LUAR lag untuk 1 tanggal di masa depan.
    Hanya menghitung fitur yang benar-benar ada di daftar_fitur.
    """
    nilai = {}
    if "is_weekend" in daftar_fitur:
        nilai["is_weekend"] = 1 if tanggal_berikutnya.weekday() >= 5 else 0
    if "hari_num" in daftar_fitur:
        nilai["hari_num"] = tanggal_berikutnya.weekday()  # 0=Senin .. 6=Minggu
    if "is_libur_nasional" in daftar_fitur:
        nilai["is_libur_nasional"] = 1 if tanggal_berikutnya.date() in kalender_libur_id else 0
    if "musim_bin" in daftar_fitur:
        nilai["musim_bin"] = lookup_musim_per_bulan.get(tanggal_berikutnya.month, 0)
    if "ada_booking_event" in daftar_fitur:
        nilai["ada_booking_event"] = 0
    return nilai


def prediksi_n_hari_kedepan(n: int = 7):
    """
    Prediksi berantai (recursive): hasil prediksi hari ke-1 dipakai sebagai
    bahan (lag) untuk menebak hari ke-2, dan seterusnya -- HANYA kalau
    model memang memakai fitur lag.
    """
    tanggal_list = df_historis["tanggal"].tolist()
    nilai_list = df_historis["jam_tersewa"].tolist()

    hasil = []
    for _ in range(n):
        tanggal_berikutnya = tanggal_list[-1] + timedelta(days=1)

        nilai_fitur = {}
        if "lag_1" in FITUR_DIPAKAI:
            nilai_fitur["lag_1"] = nilai_list[-1]
        if "lag_2" in FITUR_DIPAKAI:
            nilai_fitur["lag_2"] = nilai_list[-2]
        if "lag_7" in FITUR_DIPAKAI:
            nilai_fitur["lag_7"] = nilai_list[-7]
        nilai_fitur.update(hitung_fitur_eksogen_masa_depan(tanggal_berikutnya, FITUR_DIPAKAI))

        # susun kolom PERSIS urutan FITUR_DIPAKAI (urutan kolom wajib
        # sama dengan saat training)
        fitur = pd.DataFrame([[nilai_fitur[k] for k in FITUR_DIPAKAI]], columns=FITUR_DIPAKAI)
        pred = max(0, round(float(model.predict(fitur)[0]), 1))

        hasil.append({
            "tanggal": tanggal_berikutnya.strftime("%Y-%m-%d"),
            "prediksi_jam_tersewa": pred
        })

        tanggal_list.append(tanggal_berikutnya)
        nilai_list.append(pred)

    return hasil


def kategori_keramaian(prob: float) -> str:
    """Mengubah probabilitas keterisian (0..1) menjadi label ramah pengguna."""
    if prob >= 0.50:
        return "Ramai"
    if prob >= 0.30:
        return "Sedang"
    return "Sepi"


def prediksi_keramaian_per_jam(tanggal_target, top_n: int = 5, ada_event: int = 0):
    """
    Memprediksi probabilitas keterisian untuk setiap slot jam operasional
    pada 1 tanggal target, lalu mengembalikan daftar Top-N jam teramai
    sekaligus rincian semua jam.
    """
    if model_hourly is None or metrik_hourly is None:
        raise HTTPException(
            status_code=503,
            detail="Model per jam belum tersedia. Jalankan 'python train_model_hourly.py' terlebih dahulu."
        )

    eksogen = hitung_fitur_eksogen_masa_depan(tanggal_target, FITUR_HOURLY_DIPAKAI)
    semua_jam = []

    if ada_event == 1:
        # Aturan bisnis: jika ada booking event/turnamen, seluruh slot penuh
        for jam in SLOT_JAM_OPERASIONAL:
            semua_jam.append({
                "slot_jam": jam,
                "label_jam": f"{jam:02d}:00",
                "rentang_jam": f"{jam:02d}:00 - {(jam + 1) % 24:02d}:00",
                "probabilitas": 1.0,
                "persen": 100.0,
                "tingkat_keramaian": "Penuh (Event)",
            })
    else:
        baris_fitur = []
        for jam in SLOT_JAM_OPERASIONAL:
            nilai = dict(eksogen)
            if "slot_jam" in FITUR_HOURLY_DIPAKAI:
                nilai["slot_jam"] = jam
            baris_fitur.append([nilai[k] for k in FITUR_HOURLY_DIPAKAI])

        df_pred = pd.DataFrame(baris_fitur, columns=FITUR_HOURLY_DIPAKAI)
        daftar_prob = model_hourly.predict_proba(df_pred)[:, 1]

        for jam, prob in zip(SLOT_JAM_OPERASIONAL, daftar_prob):
            prob_val = round(float(prob), 4)
            semua_jam.append({
                "slot_jam": jam,
                "label_jam": f"{jam:02d}:00",
                "rentang_jam": f"{jam:02d}:00 - {(jam + 1) % 24:02d}:00",
                "probabilitas": prob_val,
                "persen": round(prob_val * 100, 1),
                "tingkat_keramaian": kategori_keramaian(prob_val),
            })

    # Urutkan dari probabilitas tertinggi -> ambil Top-N jam paling ramai
    top_jam_teramai = sorted(
        semua_jam,
        key=lambda item: (-item["probabilitas"], item["slot_jam"])
    )[:top_n]

    return {
        "tanggal": tanggal_target.strftime("%Y-%m-%d"),
        "is_weekend": 1 if tanggal_target.weekday() >= 5 else 0,
        "ada_event": ada_event,
        "top_n": top_n,
        "top_jam_teramai": top_jam_teramai,
        "semua_jam": semua_jam,
        "metrik_hourly": {
            "brier_score": metrik_hourly["brier_score"],
            "roc_auc": metrik_hourly["roc_auc"],
            "accuracy": metrik_hourly["accuracy"],
            "fitur_dipakai": FITUR_HOURLY_DIPAKAI,
        },
    }


def buat_penjelasan_akurasi(mae, rmse):
    """
    Mengubah angka MAE/RMSE menjadi kalimat yang bisa dipahami pemilik
    UMKM tanpa latar belakang statistik -- ini yang ditampilkan di
    dashboard, bukan angka mentahnya saja.
    """
    return {
        "rata_rata_meleset_jam": round(mae, 1),
        "meleset_terburuk_perkiraan_jam": round(rmse, 1),
        "kalimat_rata_rata": f"Secara rata-rata, prediksi meleset sekitar {mae:.1f} jam dari kenyataan.",
        "kalimat_terburuk": (
            f"Pada hari-hari dengan lonjakan tak terduga, selisihnya bisa "
            f"mendekati {rmse:.1f} jam -- ini batas atas perkiraan, bukan kejadian biasa."
        ),
    }


# =====================================================================
# ENDPOINT (pintu masuk REST API yang dipanggil dari index.html)
# =====================================================================

@app.get("/forecast")
def forecast():
    """GET /forecast -> kartu 'Prediksi Hari Ini' + bar chart 7 hari."""
    hasil_7_hari = prediksi_n_hari_kedepan(7)
    return {
        "prediksi_hari_ini": hasil_7_hari[0],
        "prediksi_7_hari": hasil_7_hari
    }


@app.get("/forecast-hourly")
def forecast_hourly(
    hari_ke: int = Query(0, ge=0, le=6, description="0 = hari prediksi pertama (hari ini), 1..6 = hari berikutnya"),
    top_n: int = Query(5, ge=1, le=18, description="Jumlah jam teramai teratas yang ditampilkan"),
    ada_event: int = Query(0, ge=0, le=1, description="1 jika ada jadwal acara/turnamen pada tanggal tersebut"),
):
    """GET /forecast-hourly -> grafik batang potrait Top-N jam paling ramai."""
    tanggal_terakhir = df_historis["tanggal"].iloc[-1]
    tanggal_target = tanggal_terakhir + timedelta(days=hari_ke + 1)
    hasil = prediksi_keramaian_per_jam(tanggal_target, top_n=top_n, ada_event=ada_event)
    hasil["hari_ke"] = hari_ke
    return hasil


@app.get("/akurasi")
def akurasi():
    """GET /akurasi -> kartu 'Akurasi Model', dengan penjelasan bahasa sederhana."""
    mae, rmse = metrik_xgboost["mae"], metrik_xgboost["rmse"]
    return {
        "mae": mae,
        "rmse": rmse,
        "fitur_dipakai": FITUR_DIPAKAI,
        "penjelasan": buat_penjelasan_akurasi(mae, rmse),
    }


@app.get("/perbandingan")
def perbandingan():
    """GET /perbandingan -> tabel XGBoost vs AutoARIMA, metrik sama & data test sama."""
    return {
        "xgboost": {"mae": metrik_xgboost["mae"], "rmse": metrik_xgboost["rmse"]},
        "autoarima": metrik_autoarima,
    }


@app.get("/")
def home():
    """Endpoint cek-sehat: buka manual di browser untuk mastiin server hidup."""
    return {
        "status": "API dashboard jalan normal",
        "model_hourly_aktif": model_hourly is not None,
    }
