"""
Model PEMBANDING: AutoARIMA (statistik klasik, bukan pohon keputusan).

File ini TERPISAH dari train_model.py karena caranya bekerja beda total.
WAJIB jalankan train_model.py DULU sebelum file ini, karena file ini
butuh "booking_harian_agregat.csv" yang dihasilkan oleh train_model.py.

Tujuannya: supaya ada pembanding yang adil buat XGBoost di tabel README
(dua model dites di data test yang SAMA PERSIS, bukan data berbeda).
"""

import pandas as pd
import json
from statsforecast import StatsForecast
from statsforecast.models import AutoARIMA
from sklearn.metrics import mean_absolute_error, mean_squared_error

# ======================================================
# LANGKAH 1: Baca data harian hasil agregasi (dari train_model.py)
# ======================================================
df = pd.read_csv('booking_harian_agregat.csv', parse_dates=['tanggal'])

# statsforecast mewajibkan nama kolom: unique_id, ds (tanggal), y (target)
df = df.rename(columns={'tanggal': 'ds', 'jam_tersewa': 'y'})
df['unique_id'] = 'lasdo_futsal'

# ======================================================
# LANGKAH 2: Split 80:20 -- PERSIS SAMA proporsinya dengan XGBoost,
# supaya perbandingannya adil (dites di rentang tanggal yang sama)
# ======================================================
split = int(len(df) * 0.8)
train = df.iloc[:split]
test = df.iloc[split:]

# ======================================================
# LANGKAH 3: Latih AutoARIMA, lalu tebak sejumlah hari data test
# ======================================================
sf = StatsForecast(models=[AutoARIMA(season_length=7)], freq='D')
sf.fit(train[['unique_id', 'ds', 'y']])

forecast = sf.predict(h=len(test))
pred = forecast['AutoARIMA'].values
aktual = test['y'].values

# ======================================================
# LANGKAH 4: Hitung & simpan akurasi (pakai fungsi sama dengan XGBoost)
# ======================================================
mae = mean_absolute_error(aktual, pred)
rmse = mean_squared_error(aktual, pred) ** 0.5

with open('metrics_second_model_daily.json', 'w') as f:
    json.dump({
        "model": "AutoARIMA",
        "mae": round(float(mae), 2),
        "rmse": round(float(rmse), 2),
        "jumlah_data_test": len(test),
    }, f, indent=2)

print(f"AutoARIMA -> MAE={mae:.2f}  RMSE={rmse:.2f}  (diuji di {len(test)} hari data test)")
print("File dihasilkan: metrics_second_model_daily.json")
