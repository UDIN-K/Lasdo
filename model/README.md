# Dashboard Prediksi Tingkat Keramaian — Lasdo Family Futsal

## Latar Belakang & Masalah

Lasdo Family Futsal menerima pemesanan lapangan lewat WhatsApp secara manual, sehingga pengelola kesulitan memperkirakan **jam-jam mana yang bakal ramai atau sepi**. Akibatnya staf/slot nggak bisa disiapkan dengan tepat, dan keputusan operasional (buka tambahan lapangan, jadwal staf, promo di jam sepi) masih berdasarkan tebakan.

Dashboard ini menjawab itu dengan menyediakan dua prediksi:
- **Berapa total jam lapangan bakal tersewa besok** (buat perencanaan harian)
- **Seberapa besar peluang tiap slot jam tertentu bakal terisi** (buat perencanaan per jam, misal nunjukin "jam 19:00 besok 80% bakal penuh")

## Struktur Proyek

```text
Folder Model Time Series Final Update/
├── app.py                          # Backend FastAPI (entry point)
├── requirements.txt
├── README.md
│
├── data/                           # Kumpulan dataset CSV
│   ├── data_booking_per_jam.csv
│   └── booking_harian_agregat.csv
│
├── models/                         # Script training, preprocessing, model & metrics
│   ├── preprocessing_hourly.py
│   ├── main_model_daily.py
│   ├── second_model_daily.py
│   ├── main_model_hourly.py
│   ├── second_model_hourly.py
│   ├── main_model_daily.json
│   ├── main_model_hourly.json
│   ├── metrics_main_model_daily.json
│   ├── metrics_main_model_hourly.json
│   ├── metrics_second_model_daily.json
│   └── metrics_second_model_hourly.json
│
└── dashboard/                      # File tampilan frontend
    ├── dashboard.html
    ├── dashboard.css
    ├── dashboard.js
    └── chart.umd.min.js
```

### Penjelasan File

| File | Fungsi |
|---|---|
| `app.py` | Backend (FastAPI) di root — baca model & metrics dari `models/`, sediakan endpoint buat frontend |
| `requirements.txt` | Daftar dependensi Python yang dibutuhkan |
| `data/data_booking_per_jam.csv` | Data mentah per slot jam (dari tim Data Science) |
| `data/booking_harian_agregat.csv` | Hasil agregasi harian dari data per jam |
| `models/preprocessing_hourly.py` | Modul preprocessing bersama untuk model per jam (di-import oleh `main_model_hourly.py` & `second_model_hourly.py` agar tidak duplikasi) |
| `models/main_model_daily.py` | Latih model **harian** (XGBoost Regressor) → prediksi total jam tersewa/hari |
| `models/second_model_daily.py` | Model pembanding harian (AutoARIMA) |
| `models/main_model_hourly.py` | Latih model **per jam** (XGBoost Classifier) → prediksi peluang terisi tiap slot jam |
| `models/second_model_hourly.py` | Model pembanding per jam (Logistic Regression) |
| `models/main_model_daily.json` / `models/main_model_hourly.json` | Model hasil training (dipakai `app.py`) |
| `models/metrics_main_model_daily.json` / `models/metrics_main_model_hourly.json` | Rapor evaluasi model utama |
| `models/metrics_second_model_daily.json` / `models/metrics_second_model_hourly.json` | Rapor evaluasi model pembanding |
| `dashboard/dashboard.html` | Markup halaman dashboard |
| `dashboard/dashboard.css` | Styling dashboard |
| `dashboard/dashboard.js` | Logika fetch API & render chart (pakai `dashboard/chart.umd.min.js`) |
| `dashboard/chart.umd.min.js` | Library Chart.js lokal untuk visualisasi grafik |

## Sumber Data

Data berasal dari tim Data Science (`data/data_booking_per_jam.csv`), berupa data historis simulasi berdasarkan pola booking nyata venue (jam operasional 06:00-24:00, dibedakan berdasarkan weekday/weekend/libur nasional). Rincian cara data dibentuk ada di catatan tim Data Science.

## Cara Menjalankan

Jalankan perintah berikut dari direktori root proyek:

```bash
pip install -r requirements.txt

python models/main_model_daily.ipynb       # latih model harian
python models/second_model_daily.ipynb     # latih model pembanding (harian)
python models/main_model_hourly.ipynb      # latih model per jam
python models/second_model_hourly.ipynb    # latih model pembanding (per jam)

uvicorn app:app --reload                # jalankan backend
```

Lalu buka `dashboard/dashboard.html` (disarankan via Live Server di VSCode).

## Perbandingan Model

Diuji pada data historis yang sama; nilai lebih kecil (MAE, RMSE, Brier Score) atau lebih besar (Accuracy, ROC-AUC) berarti lebih baik.

**Model Harian** — prediksi total jam tersewa per hari

| Model | MAE (jam) | RMSE (jam) |
|---|---|---|
| **XGBoost Regressor** (utama, dipakai produksi) | 1.091 | 1.391 |
| AutoARIMA (pembanding) | 2.42 | 3.7 |

**Model Per Jam** — prediksi peluang terisi tiap slot jam

| Model | Accuracy | Brier Score | ROC-AUC |
|---|---|---|---|
| **XGBoost Classifier** (utama, dipakai produksi) | 0.8103 | 0.1423 | 0.8298 |
| Logistic Regression (pembanding) | 0.7048 | 0.1766 | 0.7669 |

Kedua model utama dipilih karena hasilnya konsisten lebih akurat dibanding model pembanding klasik di data yang sama, bukan sekadar dipilih karena "lebih canggih".

## Catatan Metodologi Singkat

- **Fitur dipilih otomatis** lewat *forward feature selection* (nambah fitur satu-satu, dipertahankan hanya kalau beneran menurunkan error di data test) — bukan dipilih manual.
- **Model harian**: XGBoost Regressor, dievaluasi pakai MAE & RMSE, dibandingkan dengan AutoARIMA.
- **Model per jam**: XGBoost Classifier, dievaluasi pakai Accuracy & Brier Score (Log Loss & ROC-AUC tetap dihitung & disimpan di `models/metrics_main_model_hourly.json` untuk keperluan internal), dibandingkan dengan Logistic Regression. Keduanya berbagi pipeline preprocessing dari `models/preprocessing_hourly.py`.
- Split data train/test dilakukan **per tanggal (kronologis 80:20)**, bukan acak per baris, untuk mencegah kebocoran data antar hari yang sama atau dari masa depan ke masa lalu.

## Status

File ini bersifat sementara — akan diupdate lagi kalau ada perubahan struktur data/fitur dari tim Data Science.