"""
Model PEMBANDING: Logistic Regression (statistik klasik, bukan pohon
keputusan) untuk model PER JAM.

File ini TERPISAH dari train_model_hourly.py, tapi WAJIB jalankan
train_model_hourly.py DULU sebelum file ini, karena file ini butuh
"metrics_forecasting_hourly.json" (buat ambil daftar fitur yang
dipakai XGBoost, biar perbandingannya adil -- fitur & data test-nya
SAMA PERSIS, cuma algoritmanya beda).

Kenapa Logistic Regression, bukan Linear Regression?
Target kita itu KLASIFIKASI (terisi=1 / kosong=0), bukan angka bebas.
Logistic Regression -- sama kayak XGBClassifier -- punya predict_proba()
yang keluarin peluang 0-100%, jadi bisa dibandingin pakai metrik yang
sama persis (Accuracy & Brier Score).
"""

import pandas as pd
import json
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, log_loss, roc_auc_score

# ======================================================
# LANGKAH 1: Baca data & siapin fitur -- SAMA PERSIS seperti di
# train_model_hourly.py, biar datanya identik
# ======================================================
df_raw = pd.read_csv("data_booking_per_jam.csv", parse_dates=["tanggal"])
df = df_raw[df_raw["jenis_penggunaan"] == "futsal"].copy()
df["musim_bin"] = (df["musim"] == "Musim Hujan").astype(int)
df["hari_num"] = df["tanggal"].dt.dayofweek

# ======================================================
# LANGKAH 2: Ambil daftar fitur yang DIPAKAI XGBoost (hasil forward
# selection), bukan nentuin fitur sendiri -- biar adil, dua model
# dites pakai input yang sama persis
# ======================================================
with open("metrics_main_model_hourly.json") as f:
    metrik_xgb = json.load(f)
fitur = metrik_xgb["fitur_dipakai"]

# ======================================================
# LANGKAH 3: Split 80:20 per TANGGAL -- proporsi & cara bagi SAMA
# PERSIS dengan train_model_hourly.py, biar diuji di hari yang sama
# ======================================================
tanggal_unik = df["tanggal"].sort_values().unique()
batas_idx = int(len(tanggal_unik) * 0.8)
batas_tanggal = tanggal_unik[batas_idx]

mask_train = df["tanggal"] < batas_tanggal
mask_test = df["tanggal"] >= batas_tanggal

X_train, X_test = df.loc[mask_train, fitur], df.loc[mask_test, fitur]
y_train, y_test = df.loc[mask_train, "status_terisi"], df.loc[mask_test, "status_terisi"]

# ======================================================
# LANGKAH 4: Latih Logistic Regression, lalu tebak peluang data test
# ======================================================
model = LogisticRegression(max_iter=1000, random_state=42)
model.fit(X_train, y_train)

prob = model.predict_proba(X_test)[:, 1]   # peluang "terisi" (0-1)
pred = (prob >= 0.5).astype(int)            # bulatkan jadi 0/1 buat accuracy

# ======================================================
# LANGKAH 5: Hitung & simpan metrik -- SAMA PERSIS dengan yang
# dihitung buat XGBoost, biar bisa dibandingin apple-to-apple
# ======================================================
hasil = {
    "model": "LogisticRegression",
    "accuracy": round(float(accuracy_score(y_test, pred)), 4),
    "brier_score": round(float(brier_score_loss(y_test, prob)), 4),
    "log_loss": round(float(log_loss(y_test, prob)), 4),
    "roc_auc": round(float(roc_auc_score(y_test, prob)), 4),
    "fitur_dipakai": fitur,
    "jumlah_data_test": int(mask_test.sum()),
}

with open("metrics_second_model_hourly.json", "w") as f:
    json.dump(hasil, f, indent=2)

print(
    f"Logistic Regression -> Accuracy={hasil['accuracy']:.4f}  "
    f"Brier={hasil['brier_score']:.4f}  (diuji di {hasil['jumlah_data_test']} baris data test)"
)
print("File dihasilkan: metrics_second_model_hourly.json")