# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal

- **Tanggal Training**: 2026-12-04T10:25:17.545145+00:00
- **Konfigurasi & Model Terpilih**: **LinearSVC + Calibrated(isotonic)** dengan **FeatureUnion (Word 1-2 + CharWB 3-5)**
- **Dataset**: 455 sampel dasar unik + 186 sampel augmentasi sintetik (khusus data latih) = 706 sampel (11 intent)
- **Skema Split**: Stratified **70% Train (318 dasar + 133 augmentasi = 516) / 15% Validation (68) / 15% Test (69)** + **5-Fold Stratified CV** pada Train
- **Ambang Routing Terpilih**: `T_low = 0.25` (fallback), `T_high = 0.45` (eksekusi langsung; di antara keduanya = `clarification`)

## 1. Konfigurasi Preprocessing & Fitur

- **Case Folding**: Ya (`str.lower()`)
- **Entity Masking**: `__booking_code__, __phone_number__, __time__, __date__` (normalisasi slang dijalankan sebelum masking tanggal/jam berbasis kata)
- **Normalisasi Slang**: 326 entri (singkatan tanpa vokal, slang chat, partikel netral)
- **Stopword Removal**: Selektif (58 stopword/partikel netral dihapus; 95 kata tanya/negasi/domain dipertahankan)
- **Stemming**: `PySastrawi (StemmerFactory)` (placeholder `__...__` dilewati)
- **Ekstraksi Fitur**: `FeatureUnion(TfidfVectorizer(word, 1-2) + TfidfVectorizer(char_wb, 3-5, min_df=2))`

## 2. Perbandingan Konfigurasi Lama vs Baru (Split Identik 70/15/15, Seed=42)

| Konfigurasi Fitur | Model | CV Macro-F1 (Train) | Accuracy | Macro-P | Macro-R | Macro-F1 | Weighted-F1 | Latensi (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 ± 0.0312 | 72.46% | 0.7350 | 0.7186 | **0.7041** | 0.7055 | 0.0141 |
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6976 ± 0.0408 | 84.06% | 0.8460 | 0.8381 | **0.8367** | 0.8385 | 0.0127 |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6955 ± 0.0467 | 82.61% | 0.8378 | 0.8251 | **0.8247** | 0.8251 | 0.0793 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7345 ± 0.0554 | 73.91% | 0.7705 | 0.7281 | **0.7205** | 0.7259 | 0.0559 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7837 ± 0.0374 | 82.61% | 0.8339 | 0.8199 | **0.8196** | 0.8213 | 0.0483 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | LinearSVC + CalibratedClassifierCV | 0.8050 ± 0.0448 | 84.06% | 0.8554 | 0.8381 | **0.8388** | 0.8388 | 0.1158 |

## 3. Metrik Per Kelas — Model Terpilih (Test Set Baku)

| Intent | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| `batalkan_booking` | 0.8333 | 1.0000 | 0.9091 | 5 |
| `booking` | 0.7000 | 1.0000 | 0.8235 | 7 |
| `cek_ketersediaan` | 0.8333 | 0.7143 | 0.7692 | 7 |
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
| `booking` | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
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
| Model Lama (`Word Only 1-2`) | 96.00% | 48/50 | 0.9604 |
| **Model Baru (`FeatureUnion + Augmentasi`)** | **100.00%** | **50/50** | **1.0000** |

### Akurasi Per Intent pada Set Uji Gaya Chat

| Intent | Model Lama | Model Baru |
|---|---:|---:|
| `batalkan_booking` | 4/4 (100.0%) | 4/4 (100.0%) |
| `booking` | 5/5 (100.0%) | 5/5 (100.0%) |
| `cek_ketersediaan` | 5/5 (100.0%) | 5/5 (100.0%) |
| `komplain` | 4/5 (80.0%) | 5/5 (100.0%) |
| `lainnya` | 4/4 (100.0%) | 4/4 (100.0%) |
| `sapaan` | 4/4 (100.0%) | 4/4 (100.0%) |
| `status_pembayaran` | 5/5 (100.0%) | 5/5 (100.0%) |
| `tanya_fasilitas` | 5/5 (100.0%) | 5/5 (100.0%) |
| `tanya_harga` | 5/5 (100.0%) | 5/5 (100.0%) |
| `tanya_lokasi_jam` | 4/4 (100.0%) | 4/4 (100.0%) |
| `ubah_jadwal` | 3/4 (75.0%) | 4/4 (100.0%) |

## 6. Penentuan Ambang Routing (`T_low`, `T_high`, Per-Intent, & Domain-Anchor)

- **Alasan**: Dipilih global T_low=0.25 dan T_high=0.45 dari optimasi skor komposit pada validation set (N=68); ambang ketat tanpa jangkar domain T_strict_no_anchor=0.70. Ambang per intent diturunkan dari distribusi validation kelas terkait jika n_correct >= 4 (else global 0.25/0.45).
- **Statistik Validation Set**: In-domain benar (N=46): min=0.453, p10=0.5071, median=0.7466; In-domain salah (N=16): max=0.8262.

### Tabel Penurunan Ambang Per Intent (dari Validation Set)

| Intent | `T_low` | `T_high` | Support (Val) | Benar (Val) | Min Conf | p10 Conf | Metode |
|---|---:|---:|---:|---:|---:|---:|---|
| `batalkan_booking` | 0.25 | 0.52 | 6 | 6 | 0.453 | 0.5184 | validation_dist (n=6) |
| `booking` | 0.25 | 0.45 | 6 | 3 | 0.4936 | 0.5078 | global_fallback (n_correct=3 < 4) |
| `cek_ketersediaan` | 0.25 | 0.45 | 6 | 3 | 0.5025 | 0.5032 | global_fallback (n_correct=3 < 4) |
| `komplain` | 0.25 | 0.55 | 6 | 5 | 0.5494 | 0.5535 | validation_dist (n=5) |
| `lainnya` | 0.25 | 0.45 | 6 | 6 | 0.5451 | 0.6671 | fallback_class |
| `sapaan` | 0.25 | 0.54 | 6 | 5 | 0.664 | 0.6959 | validation_dist (n=5) |
| `status_pembayaran` | 0.25 | 0.56 | 6 | 6 | 0.5508 | 0.5576 | validation_dist (n=6) |
| `tanya_fasilitas` | 0.25 | 0.60 | 7 | 5 | 0.7255 | 0.7351 | validation_dist (n=5) |
| `tanya_harga` | 0.25 | 0.56 | 7 | 6 | 0.5085 | 0.558 | validation_dist (n=6) |
| `tanya_lokasi_jam` | 0.25 | 0.45 | 6 | 3 | 0.4995 | 0.533 | global_fallback (n_correct=3 < 4) |
| `ubah_jadwal` | 0.25 | 0.60 | 6 | 4 | 0.6505 | 0.6539 | validation_dist (n=4) |

## 7. Evaluasi Set Uji OOD Independen (34 Kalimat, Direct ML + Guardrail Domain-Anchor)

- **Tangkapan Langsung ML (`fallback`/`clarification`)**: **30/34 (88.24%)**
- **Sisa Lolos Direct ML (ditangani lanjutan oleh guardrail topik Node `/api/chatbot`)**:
  - `"Jadwal penerbangan Lion Air ke Bali besok pagi masih tersedia kursi?"` → `cek_ketersediaan` (79.8%, `route=action`, anchor=False)
  - `"Pasar tanah abang hari minggu ini ramai pengunjung tidak ya?"` → `cek_ketersediaan` (72.7%, `route=action`, anchor=False)
  - `"Apakah besok siang di daerah Bogor diprediksi hujan deras?"` → `cek_ketersediaan` (75.7%, `route=action`, anchor=False)
  - `"Berapa batas transfer harian rekening bank BCA tanpa ke cabang?"` → `tanya_harga` (73.8%, `route=faq`, anchor=False)

## 8. Uji Probe Parafrase 5 Pola Kesalahan Gaya Chat (5/5)

| Kalimat Probe | Target | Prediksi | Confidence | Route | Status |
|---|---|---|---:|---|---|
| `"ongkos sewa pagi lbh hemat ga kak?"` | `tanya_harga` | `tanya_harga` | 0.8502 | `faq` | **LULUS** |
| `"bantu lock jadwal main rabu mlm jm 8 ya min"` | `booking` | `booking` | 0.8664 | `action` | **LULUS** |
| `"sy mw pndah slot main ke jam 9 malem min"` | `ubah_jadwal` | `ubah_jadwal` | 0.9709 | `action` | **LULUS** |
| `"gmn prosedur ngebatalin bokingan yg udah masuk?"` | `batalkan_booking` | `batalkan_booking` | 0.9400 | `action` | **LULUS** |
| `"rumput lapangannya udah tipis banget sering bikin jatuh"` | `komplain` | `komplain` | 0.9620 | `action` | **LULUS** |

## 9. Bukti Kalibrasi Probabilitas — Test Set (ECE = `0.1548`)

- **Metode Kalibrasi Aktif**: `isotonic` | **ECE (10-bin)**: `0.1548` (`<= 0.15` = `False`)
- **Interpretasi**: Metode awal 'sigmoid' memiliki ECE=0.1921 (> 0.15); rekalibrasi 'isotonic' menurunkan ECE menjadi 0.1548 sekaligus menaikkan Macro-F1 test ke 0.8529.

| Bin Confidence | Jumlah (N) | Rata-rata Confidence | Akurasi Empiris | |Acc - Conf| |
|---|---:|---:|---:|---:|
| `[0.0, 0.1)` | 0 | - | - | - |
| `[0.1, 0.2)` | 0 | - | - | - |
| `[0.2, 0.3)` | 1 | 0.2852 | 1.0000 | 0.7148 |
| `[0.3, 0.4)` | 2 | 0.3750 | 0.5000 | 0.1250 |
| `[0.4, 0.5)` | 3 | 0.4601 | 1.0000 | 0.5399 |
| `[0.5, 0.6)` | 12 | 0.5601 | 0.9167 | 0.3565 |
| `[0.6, 0.7)` | 8 | 0.6366 | 0.6250 | 0.0116 |
| `[0.7, 0.8)` | 13 | 0.7435 | 0.9231 | 0.1796 |
| `[0.8, 0.9)` | 13 | 0.8629 | 0.8462 | 0.0167 |
| `[0.9, 1.0]` | 17 | 0.9515 | 0.8824 | 0.0691 |
- **Uji Rekalibrasi Isotonic**: ECE isotonic=`0.1548`, Test Macro-F1=`0.8529`, Dipromosikan=`True`.

> **Status Promotion Gate:** `True` — Macro-F1 Test Baku: 0.8529 (min 0.8312, Tahap 1=0.8412); Akurasi Set Gaya Chat: 96.00% -> 100.00% (min 90.00%); Probe Parafrase 5/5: `True`.

## 10. Evaluasi Model Sentimen Urgensi Keluhan (Side Quest 2)

- **Dataset Sintetik**: 240 sampel seimbang (`rendah=80`, `sedang=80`, `tinggi=80`, `isSyntheticData=True`)
- **Skema Split**: Stratified 70% Train (168) / 15% Val (36) / 15% Test (36) + 5-Fold Stratified CV
- **Model Terpilih**: **Logistic Regression (Multinomial)** (Test Macro-F1 = **`0.8645`**, Gate >= `0.7000`: **`True`**)

| Model Sentimen | CV Macro-F1 (Train) | Accuracy (Test) | Macro-P | Macro-R | **Macro-F1 (Test)** | Latensi (ms) |
|---|---:|---:|---:|---:|---:|---:|
| Multinomial Naive Bayes | 0.7818 ± 0.0502 | 80.56% | 0.8253 | 0.8056 | **0.8095** | 0.1044 |
| Logistic Regression (Multinomial) **(Terpilih)** | 0.7807 ± 0.0605 | 86.11% | 0.8808 | 0.8611 | **0.8645** | 0.1129 |
| LinearSVC + CalibratedClassifierCV | 0.7915 ± 0.0542 | 86.11% | 0.8718 | 0.8611 | **0.8630** | 0.1775 |

### Metrik Per Kelas Sentimen — Model Terpilih (Test Set)

| Kelas Urgensi | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| `rendah` | 0.9091 | 0.8333 | 0.8696 | 12 |
| `sedang` | 0.7333 | 0.9167 | 0.8148 | 12 |
| `tinggi` | 1.0000 | 0.8333 | 0.9091 | 12 |

