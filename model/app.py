"""
Backend FastAPI untuk Dashboard & Portal Admin Prediksi Keramaian Lasdo Futsal.
Membungkus model terlatih (main_model_daily / main_model_hourly) menjadi
endpoint HTTP yang bisa dipanggil baik oleh backend Express (web utama)
maupun dashboard referensi lokal.

Pembaruan Tahap 1:
- Tanggal prediksi otomatis mengikuti tanggal hari ini (WIB / UTC+7),
  sehingga otomatis bergeser setiap pergantian hari pukul 00:00 WIB
  tanpa perlu menjalankan ulang notebook (.ipynb).
- Endpoint /forecast-hourly mendukung parameter ?date=YYYY-MM-DD
  (untuk kalender Portal Admin) sekaligus ?hari_ke=0..6 (untuk dashboard referensi).
- Endpoint /akurasi menyertakan metrik model utama & pembanding langsung dari JSON.
"""

from datetime import date, datetime, timedelta, timezone
import json
import os
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
from xgboost import XGBClassifier, XGBRegressor

app = FastAPI(title="API Prediksi Keramaian Lasdo Futsal")

# Izinkan frontend / backend dari port lain mengakses API ini
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")
DATASET_DIR = os.path.join(BASE_DIR, "dataset")

WIB = timezone(timedelta(hours=7))
NAMA_HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def get_today_wib() -> date:
    """Ambil tanggal hari ini dalam zona waktu WIB (UTC+7) tanpa butuh paket tzdata."""
    return datetime.now(WIB).date()


def to_date_obj(val) -> date:
    """Normalisasi datetime / pd.Timestamp / date menjadi datetime.date."""
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    return pd.to_datetime(val).date()


def load_json_optional(path: str):
    """Baca file JSON jika ada, kembalikan None jika belum tersedia."""
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


# =====================================================================
# Model harian: prediksi total jam tersewa per hari (XGBoost Regressor)
# =====================================================================
model = XGBRegressor()
model.load_model(os.path.join(MODELS_DIR, "main_model_daily.json"))

df_historis = pd.read_csv(
    os.path.join(DATASET_DIR, "booking_harian_agregat.csv"),
    parse_dates=["tanggal"],
)

metrik_xgboost = load_json_optional(os.path.join(MODELS_DIR, "metrics_main_model_daily.json"))
if metrik_xgboost is None:
    raise FileNotFoundError("File models/metrics_main_model_daily.json tidak ditemukan.")

FITUR_DIPAKAI = metrik_xgboost["fitur_dipakai"]
metrik_second_daily = load_json_optional(os.path.join(MODELS_DIR, "metrics_second_model_daily.json"))

# =====================================================================
# Model per jam: prediksi peluang terisi tiap slot jam (XGBoost Classifier)
# =====================================================================
model_hourly = None
metrik_hourly = None
metrik_second_hourly = load_json_optional(os.path.join(MODELS_DIR, "metrics_second_model_hourly.json"))
FITUR_HOURLY_DIPAKAI = []
SLOT_JAM_OPERASIONAL = list(range(6, 24))

try:
    metrik_hourly = load_json_optional(os.path.join(MODELS_DIR, "metrics_main_model_hourly.json"))
    if metrik_hourly is not None:
        FITUR_HOURLY_DIPAKAI = metrik_hourly["fitur_dipakai"]
        SLOT_JAM_OPERASIONAL = metrik_hourly.get("slot_jam_operasional", list(range(6, 24)))
        model_hourly = XGBClassifier()
        model_hourly.load_model(os.path.join(MODELS_DIR, "main_model_hourly.json"))
except FileNotFoundError:
    model_hourly = None
    metrik_hourly = None

SEMUA_FITUR_AKTIF = set(FITUR_DIPAKAI) | set(FITUR_HOURLY_DIPAKAI)

# Kalender libur nasional Indonesia & lookup musim
kalender_libur_id = None
try:
    import holidays
    kalender_libur_id = holidays.Indonesia()
except ImportError:
    kalender_libur_id = set()

lookup_musim_per_bulan = {}
if "musim_bin" in df_historis.columns:
    df_historis["_bulan"] = df_historis["tanggal"].dt.month
    lookup_musim_per_bulan = (
        df_historis.groupby("_bulan")["musim_bin"]
        .agg(lambda x: int(x.mode()[0]))
        .to_dict()
    )


def cek_libur_nasional(tgl: date) -> int:
    """Kembalikan 1 jika tanggal adalah hari libur nasional Indonesia, 0 jika bukan."""
    if not kalender_libur_id:
        return 0
    return 1 if tgl in kalender_libur_id else 0


def hitung_fitur_eksogen_masa_depan(tanggal_target, daftar_fitur, ada_event: int = 0):
    """Hitung nilai fitur non-lag untuk 1 tanggal target."""
    tgl = to_date_obj(tanggal_target)
    nilai = {}
    if "is_weekend" in daftar_fitur:
        nilai["is_weekend"] = 1 if tgl.weekday() >= 5 else 0
    if "hari_num" in daftar_fitur:
        nilai["hari_num"] = tgl.weekday()
    if "is_libur_nasional" in daftar_fitur:
        nilai["is_libur_nasional"] = cek_libur_nasional(tgl)
    if "musim_bin" in daftar_fitur:
        # Fallback musim Indonesia: Okt-Mar hujan (1), Apr-Sep kemarau (0)
        default_musim = 0 if 4 <= tgl.month <= 9 else 1
        nilai["musim_bin"] = lookup_musim_per_bulan.get(tgl.month, default_musim)
    if "ada_booking_event" in daftar_fitur:
        nilai["ada_booking_event"] = 1 if ada_event == 1 else 0
    return nilai


def prediksi_n_hari_kedepan(n: int = 7, start_date: Optional[date] = None):
    """Prediksi total jam tersewa untuk n hari dimulai dari start_date (default: hari ini WIB)."""
    tgl_awal = to_date_obj(start_date) if start_date is not None else get_today_wib()

    butuh_lag = any(k in FITUR_DIPAKAI for k in ("lag_1", "lag_2", "lag_7"))
    nilai_list = df_historis["jam_tersewa"].tolist() if butuh_lag else []

    hasil = []
    for offset in range(n):
        tgl_target = tgl_awal + timedelta(days=offset)

        nilai_fitur = {}
        if butuh_lag:
            if "lag_1" in FITUR_DIPAKAI:
                nilai_fitur["lag_1"] = nilai_list[-1]
            if "lag_2" in FITUR_DIPAKAI:
                nilai_fitur["lag_2"] = nilai_list[-2]
            if "lag_7" in FITUR_DIPAKAI:
                nilai_fitur["lag_7"] = nilai_list[-7]

        nilai_fitur.update(hitung_fitur_eksogen_masa_depan(tgl_target, FITUR_DIPAKAI))

        # Urutan kolom harus persis sama dengan urutan saat training
        fitur = pd.DataFrame([[nilai_fitur[k] for k in FITUR_DIPAKAI]], columns=FITUR_DIPAKAI)
        pred = max(0.0, round(float(model.predict(fitur)[0]), 1))

        hasil.append({
            "tanggal": tgl_target.strftime("%Y-%m-%d"),
            "hari": NAMA_HARI[tgl_target.weekday()],
            "is_weekend": 1 if tgl_target.weekday() >= 5 else 0,
            "is_libur_nasional": cek_libur_nasional(tgl_target),
            "prediksi_jam_tersewa": pred,
        })

        if butuh_lag:
            nilai_list.append(pred)

    return hasil


def kategori_keramaian(prob: float) -> str:
    """Ubah probabilitas keterisian (0..1) jadi label ramah pengguna."""
    if prob >= 0.50:
        return "Ramai"
    if prob >= 0.30:
        return "Sedang"
    return "Sepi"


def prediksi_keramaian_per_jam(tanggal_target, top_n: int = 5, ada_event: int = 0):
    """Prediksi probabilitas keterisian tiap slot jam untuk 1 tanggal target."""
    if model_hourly is None or metrik_hourly is None:
        raise HTTPException(
            status_code=503,
            detail="Model per jam belum tersedia. Jalankan notebook main_model_hourly.ipynb terlebih dahulu.",
        )

    tgl = to_date_obj(tanggal_target)
    eksogen = hitung_fitur_eksogen_masa_depan(tgl, FITUR_HOURLY_DIPAKAI, ada_event=ada_event)
    semua_jam = []

    if ada_event == 1:
        # Aturan bisnis: kalau ada booking event/turnamen, seluruh slot penuh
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

    top_jam_teramai = sorted(
        semua_jam,
        key=lambda item: (-item["probabilitas"], item["slot_jam"]),
    )[:top_n]

    return {
        "tanggal": tgl.strftime("%Y-%m-%d"),
        "hari": NAMA_HARI[tgl.weekday()],
        "is_weekend": 1 if tgl.weekday() >= 5 else 0,
        "is_libur_nasional": cek_libur_nasional(tgl),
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
    """Ubah angka MAE/RMSE jadi kalimat yang mudah dipahami di dashboard."""
    return {
        "rata_rata_meleset_jam": round(mae, 1),
        "meleset_terburuk_perkiraan_jam": round(rmse, 1),
        "kalimat_rata_rata": f"Secara rata-rata, prediksi meleset sekitar {mae:.1f} jam dari kenyataan.",
        "kalimat_terburuk": (
            f"Pada hari-hari dengan lonjakan tak terduga, selisihnya bisa "
            f"mendekati {rmse:.1f} jam -- ini batas atas perkiraan, bukan kejadian biasa."
        ),
    }


def parse_date_param(date_str: str) -> date:
    """Validasi dan parse string tanggal YYYY-MM-DD."""
    try:
        return datetime.strptime(date_str.strip(), "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Format parameter 'date' tidak valid. Gunakan format YYYY-MM-DD (contoh: 2026-12-09).",
        )


# =====================================================================
# Endpoint HTTP
# =====================================================================

@app.get("/forecast")
def forecast(
    start_date: Optional[str] = Query(
        None,
        description="Tanggal mulai prediksi format YYYY-MM-DD (kosongkan untuk otomatis hari ini WIB)",
    ),
    days: int = Query(7, ge=1, le=14, description="Jumlah hari prediksi ke depan (default 7)"),
):
    """Kartu 'Prediksi Hari Ini' + diagram batang prediksi 7 hari ke depan."""
    tgl_mulai = parse_date_param(start_date) if start_date else get_today_wib()
    hasil_harian = prediksi_n_hari_kedepan(n=days, start_date=tgl_mulai)
    return {
        "tanggal_referensi": tgl_mulai.strftime("%Y-%m-%d"),
        "prediksi_hari_ini": hasil_harian[0],
        "prediksi_7_hari": hasil_harian,
    }


@app.get("/forecast-hourly")
def forecast_hourly(
    date: Optional[str] = Query(
        None,
        description="Tanggal target format YYYY-MM-DD (diprioritaskan jika diisi, dipakai Portal Admin)",
    ),
    hari_ke: int = Query(
        0,
        ge=0,
        le=6,
        description="Offset hari dari hari ini WIB (0 = hari ini, 1..6 = hari berikutnya)",
    ),
    top_n: int = Query(5, ge=1, le=18, description="Jumlah jam teramai teratas yang ditampilkan"),
    ada_event: int = Query(0, ge=0, le=1, description="1 jika ada jadwal acara/turnamen pada tanggal tersebut"),
):
    """Grafik tren keramaian per jam (18 slot operasional 06:00-23:00) untuk 1 hari target."""
    if date:
        tanggal_target = parse_date_param(date)
        hari_offset = (tanggal_target - get_today_wib()).days
    else:
        tanggal_target = get_today_wib() + timedelta(days=hari_ke)
        hari_offset = hari_ke

    hasil = prediksi_keramaian_per_jam(tanggal_target, top_n=top_n, ada_event=ada_event)
    hasil["hari_ke"] = hari_offset
    return hasil


@app.get("/akurasi")
def akurasi():
    """Kartu 'Rata-rata Meleset' & ringkasan metrik evaluasi model utama vs pembanding."""
    mae, rmse = metrik_xgboost["mae"], metrik_xgboost["rmse"]
    return {
        "mae": mae,
        "rmse": rmse,
        "fitur_dipakai": FITUR_DIPAKAI,
        "penjelasan": buat_penjelasan_akurasi(mae, rmse),
        "model_harian": {
            "utama": {
                "nama": "XGBoost Regressor (Model Utama)",
                "mae": mae,
                "rmse": rmse,
                "fitur_dipakai": FITUR_DIPAKAI,
            },
            "pembanding": (
                {
                    "nama": f"{metrik_second_daily.get('model', 'AutoARIMA')} (Pembanding)",
                    "mae": metrik_second_daily.get("mae"),
                    "rmse": metrik_second_daily.get("rmse"),
                }
                if metrik_second_daily
                else None
            ),
        },
        "model_per_jam": (
            {
                "utama": {
                    "nama": "XGBoost Classifier (Model Utama)",
                    "accuracy": metrik_hourly.get("accuracy"),
                    "brier_score": metrik_hourly.get("brier_score"),
                    "roc_auc": metrik_hourly.get("roc_auc"),
                    "log_loss": metrik_hourly.get("log_loss"),
                    "fitur_dipakai": FITUR_HOURLY_DIPAKAI,
                },
                "pembanding": (
                    {
                        "nama": f"{metrik_second_hourly.get('model', 'Logistic Regression')} (Pembanding)",
                        "accuracy": metrik_second_hourly.get("accuracy"),
                        "brier_score": metrik_second_hourly.get("brier_score"),
                        "roc_auc": metrik_second_hourly.get("roc_auc"),
                        "log_loss": metrik_second_hourly.get("log_loss"),
                    }
                    if metrik_second_hourly
                    else None
                ),
            }
            if metrik_hourly
            else None
        ),
    }


@app.get("/")
def home():
    """Endpoint cek-sehat: pastikan server hidup & cek tanggal WIB aktif."""
    return {
        "status": "API prediksi keramaian jalan normal",
        "tanggal_server_wib": get_today_wib().strftime("%Y-%m-%d"),
        "model_daily_aktif": model is not None,
        "model_hourly_aktif": model_hourly is not None,
        "fitur_daily": FITUR_DIPAKAI,
        "fitur_hourly": FITUR_HOURLY_DIPAKAI,
    }
