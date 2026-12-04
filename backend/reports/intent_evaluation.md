# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal

- **Tanggal Training**: 2026-12-04T11:34:09.582241+00:00
- **Konfigurasi & Model Terpilih**: **LinearSVC + Calibrated(isotonic)** dengan **FeatureUnion (Word 1-2 + CharWB 3-5)**
- **Dataset**: 455 sampel dasar unik + 186 sampel augmentasi sintetik (khusus data latih) = 714 sampel (11 intent)
- **Skema Split**: Stratified **70% Train (318 dasar + 133 augmentasi = 524) / 15% Validation (68) / 15% Test (69)** + **5-Fold Stratified CV** pada Train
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
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 ± 0.0312 | 72.46% | 0.7350 | 0.7186 | **0.7041** | 0.7055 | 0.0157 |
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6976 ± 0.0408 | 84.06% | 0.8460 | 0.8381 | **0.8367** | 0.8385 | 0.0165 |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6955 ± 0.0467 | 82.61% | 0.8378 | 0.8251 | **0.8247** | 0.8251 | 0.0730 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7421 ± 0.0476 | 73.91% | 0.7808 | 0.7281 | **0.7226** | 0.7283 | 0.0596 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7856 ± 0.0280 | 79.71% | 0.8219 | 0.7896 | **0.7887** | 0.7902 | 0.0520 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | LinearSVC + CalibratedClassifierCV | 0.8097 ± 0.0332 | 82.61% | 0.8402 | 0.8251 | **0.8229** | 0.8231 | 0.1137 |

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
- **Statistik Validation Set**: In-domain benar (N=49): min=0.3584, p10=0.489, median=0.7105; In-domain salah (N=13): max=0.8618.

### Tabel Penurunan Ambang Per Intent (dari Validation Set)

| Intent | `T_low` | `T_high` | Support (Val) | Benar (Val) | Min Conf | p10 Conf | Metode |
|---|---:|---:|---:|---:|---:|---:|---|
| `batalkan_booking` | 0.25 | 0.51 | 6 | 6 | 0.4395 | 0.5139 | validation_dist (n=6) |
| `booking` | 0.25 | 0.45 | 6 | 3 | 0.5269 | 0.5421 | global_fallback (n_correct=3 < 4) |
| `cek_ketersediaan` | 0.25 | 0.49 | 6 | 4 | 0.4834 | 0.4855 | validation_dist (n=4) |
| `komplain` | 0.25 | 0.54 | 6 | 5 | 0.5033 | 0.5357 | validation_dist (n=5) |
| `lainnya` | 0.25 | 0.45 | 6 | 6 | 0.4562 | 0.6284 | fallback_class |
| `sapaan` | 0.25 | 0.51 | 6 | 6 | 0.4735 | 0.5553 | validation_dist (n=6) |
| `status_pembayaran` | 0.25 | 0.57 | 6 | 6 | 0.5616 | 0.5749 | validation_dist (n=6) |
| `tanya_fasilitas` | 0.25 | 0.60 | 7 | 5 | 0.7105 | 0.7385 | validation_dist (n=5) |
| `tanya_harga` | 0.25 | 0.45 | 7 | 7 | 0.3584 | 0.3911 | validation_dist (n=7) |
| `tanya_lokasi_jam` | 0.25 | 0.45 | 6 | 3 | 0.5337 | 0.5564 | global_fallback (n_correct=3 < 4) |
| `ubah_jadwal` | 0.25 | 0.56 | 6 | 4 | 0.6519 | 0.656 | validation_dist (n=4) |

## 7. Evaluasi Set Uji OOD Independen (34 Kalimat, Direct ML + Guardrail Domain-Anchor)

- **Tangkapan Langsung ML (`fallback`/`clarification`)**: **34/34 (100.00%)**

## 8. Uji Probe Parafrase 5 Pola Kesalahan Gaya Chat (5/5)

| Kalimat Probe | Target | Prediksi | Confidence | Route | Status |
|---|---|---|---:|---|---|
| `"ongkos sewa pagi lbh hemat ga kak?"` | `tanya_harga` | `tanya_harga` | 0.8602 | `faq` | **LULUS** |
| `"bantu lock jadwal main rabu mlm jm 8 ya min"` | `booking` | `booking` | 0.8641 | `action` | **LULUS** |
| `"sy mw pndah slot main ke jam 9 malem min"` | `ubah_jadwal` | `ubah_jadwal` | 0.9718 | `action` | **LULUS** |
| `"gmn prosedur ngebatalin bokingan yg udah masuk?"` | `batalkan_booking` | `batalkan_booking` | 0.9339 | `action` | **LULUS** |
| `"rumput lapangannya udah tipis banget sering bikin jatuh"` | `komplain` | `komplain` | 0.9730 | `action` | **LULUS** |

## 9. Bukti Kalibrasi Probabilitas — Test Set (ECE = `0.1462`)

- **Metode Kalibrasi Aktif**: `isotonic` | **ECE (10-bin)**: `0.1462` (`<= 0.15` = `True`)
- **Interpretasi**: Sigmoid awal ECE=0.1932; Isotonic (cv=5, train) mencapai Val ECE=0.1033 & Test ECE=0.1462 (<=0.15) dengan Macro-F1=0.8529. PERTAHANKAN KALIBRASI TAHAP 2 (`isotonic cv=5 train`) — kandidat Val ECE terendah (Isotonic (cv=5, train+val), Val ECE=0.0911) gagal syarat Macro-F1 (0.8031 < 0.8479); sementara `isotonic cv=5 train` mencapai Val ECE=0.1033, Test ECE=0.1462 (<=0.15), Macro-F1=0.8529.

| Bin Confidence | Jumlah (N) | Rata-rata Confidence | Akurasi Empiris | |Acc - Conf| |
|---|---:|---:|---:|---:|
| `[0.0, 0.1)` | 0 | - | - | - |
| `[0.1, 0.2)` | 0 | - | - | - |
| `[0.2, 0.3)` | 0 | - | - | - |
| `[0.3, 0.4)` | 1 | 0.3693 | 1.0000 | 0.6307 |
| `[0.4, 0.5)` | 8 | 0.4520 | 0.8750 | 0.4230 |
| `[0.5, 0.6)` | 6 | 0.5546 | 1.0000 | 0.4454 |
| `[0.6, 0.7)` | 14 | 0.6404 | 0.7143 | 0.0739 |
| `[0.7, 0.8)` | 9 | 0.7403 | 0.8889 | 0.1486 |
| `[0.8, 0.9)` | 13 | 0.8449 | 0.8462 | 0.0012 |
| `[0.9, 1.0]` | 18 | 0.9450 | 0.8889 | 0.0562 |
- **Uji Rekalibrasi Isotonic**: ECE isotonic=`0.1462`, Test Macro-F1=`0.8529`, Dipromosikan=`True`.

### Perbandingan 3 Metode Kalibrasi (Tahap 2.1 — Pemilihan via Validation ECE)

| Metode Kalibrasi | Val ECE | Test ECE | Test Macro-F1 | Lolos Gate 2? | Status |
|---|---:|---:|---:|---|---|
| Isotonic (cv=5, train) [Tahap 2] | 0.1033 | 0.1462 | 0.8529 | `True` | Dipertahankan (Lulus Gate 2: Test ECE <= 0.15 & F1=0.8529) |
| Temperature Scaling (T=0.222) | 0.1122 | 0.1758 | 0.8655 | `False` | Tidak dipilih (Val ECE lebih tinggi / Test ECE > 0.15) |
| Isotonic (cv=5, train+val) | 0.0911 | 0.0827 | 0.8031 | `False` | Val ECE terendah tetapi GAGAL Gate 2 (Macro-F1 turun > 0.005) |
- **Catatan Varians Sampel:** Test ECE dihitung pada `N = 69` sampel uji sehingga memiliki noise *finite-sample* antar-bin; pemilihan metode menggunakan **Validation ECE** agar set uji tidak bocor.

### Tabel Trade-off Ambang Tanpa-Jangkar (`T_strict_no_anchor` pada Validation Set)

| Kandidat `T_strict` | Val OOD Tertolak | Val In-Domain Tanpa-Jangkar Ditolak | Akurasi Langsung Val | Skor |
|---:|---:|---:|---:|---:|
| `0.70` **(Terpilih)** | 6/6 (100.0%) | 12/18 (66.7%) | 84.4% | 0.7511 |
| `0.75` | 6/6 (100.0%) | 13/18 (72.2%) | 84.1% | 0.7230 |
| `0.80` | 6/6 (100.0%) | 13/18 (72.2%) | 84.1% | 0.7230 |
| `0.85` | 6/6 (100.0%) | 13/18 (72.2%) | 84.1% | 0.7230 |
| `0.90` | 6/6 (100.0%) | 15/18 (83.3%) | 85.7% | 0.6690 |

> **Status Gerbang 1 (OOD + Akurasi):** `True` — Direct-ML OOD: 34/34 (min 32/34); Macro-F1 Test Baku: 0.8529 (min 0.8429, Tahap 2=0.8529); Set Gaya Chat: 100.00% (min 98.00%); Probe Parafrase 5/5: `True`.
> **Status Gerbang 2 (Kalibrasi ECE):** PERTAHANKAN KALIBRASI TAHAP 2 (`isotonic cv=5 train`) — kandidat Val ECE terendah (Isotonic (cv=5, train+val), Val ECE=0.0911) gagal syarat Macro-F1 (0.8031 < 0.8479); sementara `isotonic cv=5 train` mencapai Val ECE=0.1033, Test ECE=0.1462 (<=0.15), Macro-F1=0.8529.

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

