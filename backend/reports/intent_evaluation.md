# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal

- **Tanggal Training**: 2026-12-04T08:43:34.274645+00:00
- **Konfigurasi & Model Terpilih**: **LinearSVC + CalibratedClassifierCV** dengan **FeatureUnion (Word 1-2 + CharWB 3-5)**
- **Dataset**: 455 sampel dasar unik + 185 sampel augmentasi sintetik (khusus data latih) = 640 sampel (11 intent)
- **Skema Split**: Stratified **70% Train (318 dasar + 128 augmentasi = 446) / 15% Validation (68) / 15% Test (69)** + **5-Fold Stratified CV** pada Train
- **Ambang Routing Terpilih**: `T_low = 0.25` (fallback), `T_high = 0.45` (eksekusi langsung; di antara keduanya = `clarification`)

## 1. Konfigurasi Preprocessing & Fitur

- **Case Folding**: Ya (`str.lower()`)
- **Entity Masking**: `__booking_code__, __phone_number__, __time__, __date__` (normalisasi slang dijalankan sebelum masking tanggal/jam berbasis kata)
- **Normalisasi Slang**: 293 entri (singkatan tanpa vokal, slang chat, partikel netral)
- **Stopword Removal**: Selektif (58 stopword/partikel netral dihapus; 95 kata tanya/negasi/domain dipertahankan)
- **Stemming**: `PySastrawi (StemmerFactory)` (placeholder `__...__` dilewati)
- **Ekstraksi Fitur**: `FeatureUnion(TfidfVectorizer(word, 1-2) + TfidfVectorizer(char_wb, 3-5, min_df=2))`

## 2. Perbandingan Konfigurasi Lama vs Baru (Split Identik 70/15/15, Seed=42)

| Konfigurasi Fitur | Model | CV Macro-F1 (Train) | Accuracy | Macro-P | Macro-R | Macro-F1 | Weighted-F1 | Latensi (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 ± 0.0312 | 71.01% | 0.7244 | 0.7056 | **0.6929** | 0.6930 | 0.0264 |
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6934 ± 0.0391 | 84.06% | 0.8484 | 0.8381 | **0.8381** | 0.8380 | 0.0265 |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6880 ± 0.0461 | 82.61% | 0.8391 | 0.8251 | **0.8263** | 0.8248 | 0.1404 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7204 ± 0.0239 | 66.67% | 0.6650 | 0.6675 | **0.6465** | 0.6441 | 0.0887 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7773 ± 0.0374 | 78.26% | 0.7912 | 0.7788 | **0.7797** | 0.7796 | 0.0931 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | LinearSVC + CalibratedClassifierCV **(Terpilih)** | 0.8222 ± 0.0402 | 84.06% | 0.8503 | 0.8433 | **0.8412** | 0.8383 | 0.2390 |

## 3. Metrik Per Kelas — Model Terpilih (Test Set Baku)

| Intent | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| `batalkan_booking` | 0.8333 | 1.0000 | 0.9091 | 5 |
| `booking` | 0.6667 | 0.8571 | 0.7500 | 7 |
| `cek_ketersediaan` | 0.7143 | 0.7143 | 0.7143 | 7 |
| `komplain` | 0.7500 | 0.5000 | 0.6000 | 6 |
| `lainnya` | 0.8750 | 1.0000 | 0.9333 | 7 |
| `sapaan` | 1.0000 | 1.0000 | 1.0000 | 6 |
| `status_pembayaran` | 1.0000 | 1.0000 | 1.0000 | 6 |
| `tanya_fasilitas` | 0.7143 | 0.7143 | 0.7143 | 7 |
| `tanya_harga` | 1.0000 | 0.8571 | 0.9231 | 7 |
| `tanya_lokasi_jam` | 1.0000 | 0.8333 | 0.9091 | 6 |
| `ubah_jadwal` | 0.8000 | 0.8000 | 0.8000 | 5 |

## 4. Confusion Matrix Model Terpilih (Test Set Baku)

| Aktual \ Pred | batalkan | booking | cek_kete | komplain | lainnya | sapaan | status_p | tanya_fa | tanya_ha | tanya_lo | ubah_jad |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `batalkan_booking` | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `booking` | 0 | 6 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `cek_ketersediaan` | 0 | 2 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `komplain` | 1 | 0 | 0 | 3 | 0 | 0 | 0 | 1 | 0 | 0 | 1 |
| `lainnya` | 0 | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| `sapaan` | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | 0 |
| `status_pembayaran` | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| `tanya_fasilitas` | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| `tanya_harga` | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 |
| `tanya_lokasi_jam` | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 5 | 0 |
| `ubah_jadwal` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 4 |

## 5. Evaluasi Set Uji Gaya Chat Independen (50 Kalimat)

| Konfigurasi | Akurasi Set Gaya Chat | Benar / Total | Macro-F1 Set Gaya Chat |
|---|---:|---:|---:|
| Model Lama (`Word Only 1-2`) | 84.00% | 42/50 | 0.8301 |
| **Model Baru (`FeatureUnion + Augmentasi`)** | **90.00%** | **45/50** | **0.9040** |

### Akurasi Per Intent pada Set Uji Gaya Chat

| Intent | Model Lama | Model Baru |
|---|---:|---:|
| `batalkan_booking` | 1/4 (25.0%) | 3/4 (75.0%) |
| `booking` | 4/5 (80.0%) | 4/5 (80.0%) |
| `cek_ketersediaan` | 5/5 (100.0%) | 5/5 (100.0%) |
| `komplain` | 4/5 (80.0%) | 4/5 (80.0%) |
| `lainnya` | 4/4 (100.0%) | 4/4 (100.0%) |
| `sapaan` | 4/4 (100.0%) | 4/4 (100.0%) |
| `status_pembayaran` | 5/5 (100.0%) | 5/5 (100.0%) |
| `tanya_fasilitas` | 5/5 (100.0%) | 5/5 (100.0%) |
| `tanya_harga` | 4/5 (80.0%) | 4/5 (80.0%) |
| `tanya_lokasi_jam` | 3/4 (75.0%) | 4/4 (100.0%) |
| `ubah_jadwal` | 3/4 (75.0%) | 3/4 (75.0%) |

### Sisa Kesalahan Model Baru pada Set Gaya Chat

- `"ongkos main pagi lbh murah ga kak?"` (`ongkos main pagi lbh murah tidak kakak`) — Aktual: `tanya_harga`, Prediksi: `tanya_fasilitas` (33.3%)
- `"tolong lock jadwal buat jumat mlm jm 9 ya min"` (`tolong lock jadwal jumat malam jam __time__ admin`) — Aktual: `booking`, Prediksi: `cek_ketersediaan` (41.0%)
- `"sy minta pndah slot ke jam 10 malem aja kak"` (`minta pndah slot jam __time__ malam kakak`) — Aktual: `ubah_jadwal`, Prediksi: `booking` (35.6%)
- `"gmn cara ngebatalin boking yg udah masuk ya"` (`bagaimana cara ngebatalin booking sudah masuk`) — Aktual: `batalkan_booking`, Prediksi: `status_pembayaran` (45.6%)
- `"rumput lpgn B udh tipis jd bikin sering jatuh"` (`rumput lapang b sudah tipis jd sering jatuh`) — Aktual: `komplain`, Prediksi: `tanya_fasilitas` (44.7%)

## 6. Penentuan Ambang Routing (`T_low` & `T_high`)

- **Alasan**: Dipilih T_low=0.25 dan T_high=0.45 dari optimasi skor komposit pada validation set (N=68). Confidence < 0.25 atau kelas 'lainnya' masuk fallback guardrail; [0.25, 0.45) memicu klarifikasi top-3; >= 0.45 eksekusi langsung.
- **Statistik Validation Set**: In-domain benar (N=52): min=0.3024, p10=0.4516, median=0.6468; In-domain salah (N=10): max=0.8017.

> **Status Promotion Gate:** `True` — Macro-F1 Test Baku: 0.8381 -> 0.8412; Akurasi Set Gaya Chat: 84.00% -> 90.00%.
