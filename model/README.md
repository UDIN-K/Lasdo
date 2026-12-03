# Dashboard Prediksi Tingkat Keramaian (Sementara)

Dashboard buat prediksi **jam tersewa per hari** (regresi) dan **peluang terisi per jam** (klasifikasi) venue futsal, berdasarkan data historis booking.

## Struktur File

| File | Fungsi |
|---|---|
| `data_booking_per_jam.csv` | Data mentah per slot jam (dari tim DS) |
| `booking_harian_agregat.csv` | Hasil agregasi harian dari data di atas |
| `main_model_daily.py` | Latih model **harian** (XGBoost Regressor) → prediksi total jam tersewa/hari |
| `main_model_hourly.py` | Latih model **per jam** (XGBoost Classifier) → prediksi peluang terisi tiap slot jam |
| `second_model_daily.py` | Model pembanding untuk model harian |
| `model_forecasting_daily.json` / `model_forecasting_hourly.json` | Model hasil training (dipakai `app.py`) |
| `metrics_forecasting_daily.json` / `metrics_forecasting_hourly.json` | Rapor evaluasi tiap model (MAE/RMSE untuk harian, Accuracy/Brier Score untuk per jam) |
| `metrics_autoarima.json` | Rapor evaluasi AutoARIMA |
| `app.py` | Backend (FastAPI) — baca model & metrics, sediakan endpoint buat frontend |
| `index.html` + `chart.umd.min.js` | Frontend dashboard |

## Cara Menjalankan

```bash
pip install -r requirements.txt

python train_model_daily.py      # latih model harian
python autoarima_model.py        # latih model pembanding (harian)
python train_model_hourly.py     # latih model per jam

uvicorn app:app --reload         # jalankan backend
```
Lalu buka `index.html` (disarankan via Live Server di VSCode).

## Catatan Metodologi Singkat

- **Fitur dipilih otomatis** lewat *forward feature selection* (nambah fitur satu-satu, dipertahankan hanya kalau beneran menurunkan error di data test) — bukan dipilih manual.
- **Model harian**: XGBoost Regressor, dievaluasi pakai MAE & RMSE, dibandingkan dengan AutoARIMA.
- **Model per jam**: XGBoost Classifier, dievaluasi pakai Accuracy & Brier Score (Log Loss & ROC-AUC tetap dihitung & disimpan di `metrics_forecasting_hourly.json` untuk keperluan internal, tapi tidak ditampilkan ke user di dashboard).

## Status

File ini bersifat sementara — akan diupdate lagi kalau ada perubahan struktur data/fitur dari tim DS.