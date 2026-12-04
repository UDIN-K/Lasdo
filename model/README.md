# Dashboard Prediksi Tingkat Keramaian — Lasdo Family Futsal

## Latar Belakang & Masalah

Lasdo Family Futsal menerima pemesanan lapangan lewat WhatsApp secara manual, sehingga pengelola kesulitan memperkirakan **jam-jam mana yang bakal ramai atau sepi**. Akibatnya staf/slot nggak bisa disiapkan dengan tepat, dan keputusan operasional (buka tambahan lapangan, jadwal staf, promo di jam sepi) masih berdasarkan tebakan.

Dashboard ini menjawab itu dengan menyediakan dua prediksi:
- **Berapa total jam lapangan bakal tersewa besok** (buat perencanaan harian)
- **Seberapa besar peluang tiap slot jam tertentu bakal terisi** (buat perencanaan per jam, misal nunjukin "jam 19:00 besok 80% bakal penuh")

## Struktur File

| File | Fungsi |
|---|---|
| `data_booking_per_jam.csv` | Data mentah per slot jam (dari tim Data Science) |
| `booking_harian_agregat.csv` | Hasil agregasi harian dari data di atas |
| `main_model_daily.py` | Latih model **harian** (XGBoost Regressor) → prediksi total jam tersewa/hari |
| `main_model_hourly.py` | Latih model **per jam** (XGBoost Classifier) → prediksi peluang terisi tiap slot jam |
| `second_model_daily.py` | Model pembanding harian (AutoARIMA) |
| `second_model_hourly.py` | Model pembanding per jam (Logistic Regression) |
| `main_model_daily.json` / `main_model_hourly.json` | Model hasil training (dipakai `app.py`) |
| `metrics_main_model_daily.json` / `metrics_main_model_hourly.json` | Rapor evaluasi model utama |
| `metrics_second_model_daily.json` / `metrics_second_model_hourly.json` | Rapor evaluasi model pembanding |
| `app.py` | Backend (FastAPI) — baca model & metrics, sediakan endpoint buat frontend |
| `dashboard.html` | Markup halaman dashboard |
| `dashboard.css` | Styling dashboard |
| `dashboard.js` | Logika fetch API & render chart (pakai `chart.umd.min.js`) |

## Sumber Data

Data berasal dari tim Data Science (`data_booking_per_jam.csv`), berupa data historis simulasi berdasarkan pola booking nyata venue (jam operasional 06:00-24:00, dibedakan berdasarkan weekday/weekend/libur nasional). Rincian cara data dibentuk ada di catatan tim Data Science.

## Cara Menjalankan

```bash
pip install -r requirements.txt

python main_model_daily.py       # latih model harian
python second_model_daily.py     # latih model pembanding (harian)
python main_model_hourly.py      # latih model per jam
python second_model_hourly.py    # latih model pembanding (per jam)

uvicorn app:app --reload         # jalankan backend
```
Lalu buka `dashboard.html` (disarankan via Live Server di VSCode).

## Perbandingan Model

Diuji pada data historis yang sama; nilai lebih kecil (MAE, RMSE, Brier Score) atau lebih besar (Accuracy, ROC-AUC) berarti lebih baik.

**Model Harian** — prediksi total jam tersewa per hari

| Model | MAE (jam) | RMSE (jam) |
|---|---|---|
| **XGBoost Regressor** (utama, dipakai produksi) | 1.20 | 1.62 |
| AutoARIMA (pembanding) | 2.20 | 3.10 |

**Model Per Jam** — prediksi peluang terisi tiap slot jam

| Model | Accuracy | Brier Score | ROC-AUC |
|---|---|---|---|
| **XGBoost Classifier** (utama, dipakai produksi) | 0.797 | 0.144 | 0.846 |
| Logistic Regression (pembanding) | 0.703 | 0.183 | 0.758 |

Kedua model utama dipilih karena hasilnya konsisten lebih akurat dibanding model pembanding klasik di data yang sama, bukan sekadar dipilih karena "lebih canggih".

## Catatan Metodologi Singkat

- **Fitur dipilih otomatis** lewat *forward feature selection* (nambah fitur satu-satu, dipertahankan hanya kalau beneran menurunkan error di data test) — bukan dipilih manual.
- **Model harian**: XGBoost Regressor, dievaluasi pakai MAE & RMSE, dibandingkan dengan AutoARIMA.
- **Model per jam**: XGBoost Classifier, dievaluasi pakai Accuracy & Brier Score (Log Loss & ROC-AUC tetap dihitung & disimpan di `metrics_main_model_hourly.json` untuk keperluan internal, model ini dibandingkan dengan Logistic Regression
- Split data train/test dilakukan **per tanggal (kronologis 80:20)**, bukan acak per baris, untuk mencegah kebocoran data antar hari yang sama atau dari masa depan ke masa lalu.

## Status

File ini bersifat sementara — akan diupdate lagi kalau ada perubahan struktur data/fitur dari tim Data Science.