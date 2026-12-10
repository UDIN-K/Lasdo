# Data Handoff — Lasdo Family Futsal
**Untuk Tim Full-stack & Gen AI**  
**Versi**: 1.2 | **Tanggal**: 2026-12-10 | **Penanggung Jawab**: Muhamad Agung Somomiharjo (Data Scientist)

---

## ⚠️ PERINGATAN PENTING
> **SELURUH DATA BERSIFAT SINTETIS (DUMMY)**  
> Kolom `sumber_data = "dummy_simulasi"`  
> **JANGAN** gunakan untuk keputusan produksi / pricing nyata sebelum diganti data UMKM asli.  
> Pola berbasis *Bike Sharing Dataset* (Washington D.C., 2011–2012) — karakteristik cuaca, libur, komuter berbeda dengan futsal Indonesia.

---

## 📁 File Data Utama
| File | Ukuran | Periode | Deskripsi |
|------|--------|---------|-----------|
| `Data/dataset/processed/data_booking_per_jam.csv` | 13.158 rows × 12 kolom | 2024-01-01 s.d. 2025-12-31 | Booking per jam (slot 06:00–23:00) |
| `Data/dataset/generated/data_booking_per_jam_asumsi_2026.csv` | 6.570 rows × 12 kolom | 2026-01-01 s.d. 2026-12-31 | Data sintetis per jam untuk skenario inferensi/evaluasi model |
| `Data/dataset/processed/tanggal_acara.csv` | 57 rows | 2024-01-01 s.d. 2025-12-31 | Tanggal dengan event/acara (seed 42) |

## Data Asumsi 2026 & Generator

File `data_booking_per_jam_asumsi_2026.csv` dibuat oleh
`Data/dataset/generated/generate_asumsi_booking.py`. Jalankan dari root repository:

```bash
python Data/dataset/generated/generate_asumsi_booking.py
```

Tanpa argumen, generator membaca `Data/dataset/processed/data_booking_per_jam.csv` sebagai
acuan pola dan menulis `Data/dataset/generated/data_booking_per_jam_asumsi_2026.csv`.
Output mencakup 365 tanggal × 18 slot operasional (`slot_jam` 6–23), dengan
`sumber_data = dummy_asumsi`. Seed default `42` membuat hasil dapat direproduksi.

Okupansi futsal disimulasikan dari peluang historis per slot jam dan kategori
hari kerja, akhir pekan, serta libur. Generator juga membuat blok acara 1–5 hari
dengan seluruh slot berstatus terisi. Kalender menandai 17 libur nasional dan 8
cuti bersama SKB 2026. Tanggal 10 November ikut diberi flag untuk kebutuhan
dataset sebagai Hari Pahlawan, meskipun bukan tanggal merah resmi.

Data ini **bukan transaksi aktual**. Gunakan untuk menguji alur inferensi atau
membuat evaluasi skenario sintetis; jangan melaporkannya sebagai prediksi
terverifikasi, data booking nyata, atau dasar keputusan operasional.

## Panduan untuk Tim Gen AI: Model Terlatih

Model tersimpan di folder `model/`. Daftar fitur yang dipakai saat training
tersimpan di file `metrics_main_model_hourly.json` dan
`metrics_main_model_daily.json`. Gunakan daftar fitur dari file metrics agar
urutan/kontrak input tetap sama dengan model; jangan menebak fitur dari semua
kolom CSV.

| Model | Target | Fitur model saat ini | Panduan input |
|---|---|---|---|
| Per jam (`main_model_hourly.json`) | `status_terisi` | `slot_jam`, `hari_num` | Hitung `hari_num` dari tanggal (`Senin=0` s.d. `Minggu=6`). Prediksi baris `futsal`; acara yang sudah diketahui ditangani sebagai aturan bisnis, bukan dipelajari dari label acara. |
| Harian (`main_model_daily.json`) | `jam_tersewa` per tanggal | `ada_booking_event`, `is_weekend`, `lag_1`, `musim_bin` | Agregasikan slot ke tingkat tanggal. `lag_1` harus berasal dari hari sebelumnya yang sudah diketahui atau prediksi sebelumnya, bukan label hari yang sedang diprediksi. |

Untuk inferensi offline per jam dengan artefak dan fitur saat ini:

```python
import json
import pandas as pd
from xgboost import XGBClassifier

df = pd.read_csv(
  "Data/dataset/generated/data_booking_per_jam_asumsi_2026.csv",
  parse_dates=["tanggal"],
)
with open("model/metrics_main_model_hourly.json", encoding="utf-8") as file:
  metrics = json.load(file)
model = XGBClassifier()
model.load_model("model/main_model_hourly.json")

df["hari_num"] = df["tanggal"].dt.dayofweek
mask_futsal = df["jenis_penggunaan"].eq("futsal")
features = metrics["fitur_dipakai"]
df.loc[mask_futsal, "probabilitas_model"] = model.predict_proba(
  df.loc[mask_futsal, features]
)[:, 1]
```

`status_terisi` dan `jumlah_booking` adalah label, **jangan masukkan sebagai
fitur input**. Untuk mengevaluasi skenario sintetis, bandingkan probabilitas
prediksi dengan `status_terisi` setelah prediksi dibuat, lalu beri label hasil
evaluasinya sebagai sintetis. Pada file generator, baris `acara` memang dibuat
penuh; perlakukan itu sebagai skenario acara yang diketahui, bukan keluaran
probabilitas classifier.

Backend `model/app.py` saat ini menyediakan prediksi per jam untuk horizon
beberapa hari melalui endpoint `/forecast-hourly`; endpoint itu tidak menerima
CSV satu tahun secara langsung. Untuk inferensi batch sepanjang 2026, gunakan
alur offline di atas atau buat endpoint batch terpisah. Hasil tetap bersifat
eksperimen karena model dilatih dari data sintetis.

---

## 📋 Skema Kolom (`data_booking_per_jam.csv`)

| Kolom | Tipe | Nullable | Nilai/Range | Deskripsi |
|-------|------|----------|-------------|-----------|
| `tanggal` | date (YYYY-MM-DD) | ❌ | 2024-01-01 – 2025-12-31 | Tanggal booking |
| `hari` | string | ❌ | Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, Minggu | Nama hari (Bahasa Indonesia) |
| `musim` | string | ❌ | Musim Hujan, Musim Kemarau | Musim Indonesia |
| `jam_mulai` | string | ❌ | "06" – "23" | Jam mulai slot (format string) |
| `jam_selesai` | string | ❌ | "07" – "24" | Jam selesai slot |
| `slot_jam` | integer | ❌ | 6 – 23 | Jam sebagai representasi numerik slot |
| `is_weekend` | integer (0/1) | ❌ | 0 = Weekday, 1 = Sabtu/Minggu | Flag akhir pekan |
| `is_libur_nasional` | integer (0/1) | ❌ | 0 = Biasa, 1 = Libur nasional ID | Flag hari libur (library `holidays.Indonesia`) |
| `jenis_penggunaan` | string | ❌ | futsal, acara | Tipe booking |
| `jumlah_booking` | integer (0/1) | ❌ | 0 = Kosong, 1 = Terisi | **Target Regresi** (biner) |
| `status_terisi` | integer (0/1) | ❌ | 0 = Kosong, 1 = Terisi | **Target Klasifikasi** (sama dg jumlah_booking) |
| `sumber_data` | string | ❌ | "dummy_simulasi" | Penanda data sintetis |

---

## 🎯 Target Modeling
| Task | Target Kolom | Tipe | Catatan |
|------|--------------|------|---------|
| **Klasifikasi Occupancy** | `status_terisi` | Binary (0/1) | Prediksi slot terisi/kosong |
| **Regresi Volume** | `jumlah_booking` | Binary (0/1) | Sama dengan klasifikasi (karena 1 court) |

> **Note**: Karena Lasdo MVP hanya 1 lapangan, `jumlah_booking` maksimal 1 per slot. Jika nanti multi-court, kolom ini jadi count (0, 1, 2, ...).

---

## 🔧 Feature Engineering Siap Pakai

### Fitur Dasar (langsung dari CSV)
```python
# Numerik
slot_jam, is_weekend, is_libur_nasional

# Kategorikal (butuh encoding)
hari, musim, jenis_penggunaan
```

### Fitur Temporal (buat di pipeline)
```python
df['bulan'] = df['tanggal'].dt.month
df['kuartal'] = df['tanggal'].dt.quarter
df['minggu_ke'] = df['tanggal'].dt.isocalendar().week

# Lag features (per slot_jam)
df['lag_1'] = df.groupby('slot_jam')['status_terisi'].shift(1)
df['lag_7'] = df.groupby('slot_jam')['status_terisi'].shift(7)
df['rolling_mean_7'] = df.groupby('slot_jam')['status_terisi'].shift(1).rolling(7).mean().values
```

---

## ✂️ Split Temporal Direkomendasikan

| Set | Periode | Jumlah Hari | Gunakan Untuk |
|-----|---------|-------------|---------------|
| **Train** | 2024-01-01 – 2024-10-31 | 305 | Training model |
| **Validation** | 2024-11-01 – 2024-12-31 | 61 | Hyperparameter tuning |
| **Test** | 2025-01-01 – 2025-06-30 | 181 | Evaluasi final pre-production |
| **Holdout (Produksi)** | 2025-07-01 – 2025-12-31 | 184 | Final evaluation / monitoring |

> **Penting**: Split **berurutan waktu** (bukan random shuffle) — menghindari data leakage.

---

## 📦 Format JSON untuk API / Frontend Integration

### Request: Prediksi Occupancy 7 Hari ke Depan
```json
POST /api/v1/predict/occupancy
{
  "tanggal_mulai": "2025-12-08",
  "hari_ke_depan": 7,
  "slot_jam": [6, 7, 8, ..., 23]
}
```

### Response: Prediksi per Slot
```json
{
  "predictions": [
    {
      "tanggal": "2025-12-08",
      "hari": "Senin",
      "slot_jam": 20,
      "jam_mulai": "20",
      "jam_selesai": "21",
      "predicted_probability": 0.8757,
      "predicted_status": 1,
      "confidence": "high"
    },
    {
      "tanggal": "2025-12-08",
      "hari": "Senin",
      "slot_jam": 7,
      "jam_mulai": "07",
      "jam_selesai": "08",
      "predicted_probability": 0.1243,
      "predicted_status": 0,
      "confidence": "high"
    }
  ],
  "model_version": "v1.0-dummy",
  "generated_at": "2025-12-07T10:30:00Z",
  "warning": "Model trained on synthetic data — not for production decisions"
}
```

### Request: Rekomendasi Promosi (Slot Kosong)
```json
POST /api/v1/recommend/promo-slots
{
  "tanggal_mulai": "2025-12-08",
  "hari_ke_depan": 14,
  "min_probability": 0.3,
  "max_probability": 0.6
}
```

### Response: Slot Rekomendasi Promosi
```json
{
  "recommended_slots": [
    {
      "tanggal": "2025-12-13",
      "hari": "Sabtu",
      "slot_jam": 10,
      "jam_range": "10:00-11:00",
      "current_occupancy_prob": 0.35,
      "suggested_discount_pct": 25,
      "reason": "Weekend morning - low occupancy, high potential"
    }
  ]
}
```

---

## 🐍 Contoh Python: Load & Preprocess (untuk Tim Gen AI)

```python
import pandas as pd
import numpy as np
from sklearn.model_selection import TimeSeriesSplit

# 1. Load
df = pd.read_csv('Data/dataset/processed/data_booking_per_jam.csv', parse_dates=['tanggal'])

# 2. Filter periode (contoh: train set)
train = df[(df['tanggal'] >= '2024-01-01') & (df['tanggal'] <= '2024-10-31')].copy()

# 3. Feature engineering
train['bulan'] = train['tanggal'].dt.month
train['is_weekend'] = train['is_weekend'].astype(int)
train['is_libur_nasional'] = train['is_libur_nasional'].astype(int)

# Lag features (per slot)
train['lag_7'] = train.groupby('slot_jam')['status_terisi'].shift(7)
train['rolling_7'] = train.groupby('slot_jam')['status_terisi'].shift(1).rolling(7, min_periods=1).mean().values

# 4. Encoding kategorikal
train_enc = pd.get_dummies(train, columns=['hari', 'musim', 'jenis_penggunaan'], drop_first=True)

# 5. Drop kolom tidak dipakai
drop_cols = ['tanggal', 'jam_mulai', 'jam_selesai', 'sumber_data', 'jumlah_booking']
X = train_enc.drop(columns=drop_cols + ['status_terisi'], errors='ignore')
y = train_enc['status_terisi']

# 6. Handle NaN dari lag/shift
X = X.fillna(0)
y = y.fillna(0)

print(f"Train shape: {X.shape}")  # ~5,490 rows × ~15 features
```

---

## ✅ Checklist Validasi (Sudah Dilakukan di Notebook)
- [x] Missing values: 0 di semua kolom
- [x] Duplikasi `tanggal` + `slot_jam`: 0
- [x] Grid lengkap: 366 hari × 18 slot = 6.588 rows/tahun (tidak ada hole)
- [x] `jumlah_booking == status_terisi`: 100% konsisten
- [x] `slot_jam` range 6–23: valid
- [x] `hari`: 7 nilai valid (Senin–Minggu)
- [x] `musim`: 2 nilai valid (Hujan, Kemarau)
- [x] `jenis_penggunaan`: 2 nilai valid (futsal, acara)
- [x] Binary flags (`is_weekend`, `is_libur_nasional`): 0/1 only
- [x] Target `status_terisi`: biner 0/1, seimbang ~34% terisi

---

## 📞 Kontak & Iterasi
| Butuh | Hubungi |
|-------|---------|
| Penjelasan fitur / target | Data Scientist (Agung) |
| Integrasi API / Format JSON | Backend Engineer |

---

## 📝 Changelog
| Versi | Tanggal | Perubahan | Oleh |
|-------|---------|-----------|------|
| 1.0 | 2025-12-07 | Initial handoff dari notebook `adjusment_table_analysis.ipynb` | Agung (DS) |
| 1.1 | 2026-12-08 | Update versi & perbaikan minor | Agung (DS) |
| 1.2 | 2026-12-10 | Update path file mengikuti struktur folder baru | Agung (DS) |

---

*File ini di-generate dari `Data/notebooks/adjusment_table_analysis.ipynb` Cell 73 (Data Handoff section). Untuk detail EDA, visualisasi, dan metodologi lengkap, buka notebook tersebut.*