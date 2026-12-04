# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal

- **Tanggal Training**: 2026-12-04T09:58:43.359180+00:00
- **Konfigurasi & Model Terpilih**: **LinearSVC + CalibratedClassifierCV** dengan **FeatureUnion (Word 1-2 + CharWB 3-5)**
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
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 ± 0.0312 | 72.46% | 0.7350 | 0.7186 | **0.7041** | 0.7055 | 0.0136 |
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6976 ± 0.0408 | 84.06% | 0.8460 | 0.8381 | **0.8367** | 0.8385 | 0.0131 |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6955 ± 0.0467 | 82.61% | 0.8378 | 0.8251 | **0.8247** | 0.8251 | 0.0747 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7345 ± 0.0554 | 73.91% | 0.7705 | 0.7281 | **0.7205** | 0.7259 | 0.0494 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7837 ± 0.0374 | 82.61% | 0.8339 | 0.8199 | **0.8196** | 0.8213 | 0.0487 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | LinearSVC + CalibratedClassifierCV **(Terpilih)** | 0.8050 ± 0.0448 | 84.06% | 0.8554 | 0.8381 | **0.8388** | 0.8388 | 0.1112 |

## 3. Metrik Per Kelas — Model Terpilih (Test Set Baku)

| Intent | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| `batalkan_booking` | 0.8000 | 0.8000 | 0.8000 | 5 |
| `booking` | 0.6364 | 1.0000 | 0.7778 | 7 |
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
| `batalkan_booking` | 4 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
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
- **Statistik Validation Set**: In-domain benar (N=45): min=0.3406, p10=0.4638, median=0.6504; In-domain salah (N=17): max=0.7928.

### Tabel Penurunan Ambang Per Intent (dari Validation Set)

| Intent | `T_low` | `T_high` | Support (Val) | Benar (Val) | Min Conf | p10 Conf | Metode |
|---|---:|---:|---:|---:|---:|---:|---|
| `batalkan_booking` | 0.25 | 0.60 | 6 | 5 | 0.6278 | 0.6368 | validation_dist (n=5) |
| `booking` | 0.25 | 0.45 | 6 | 3 | 0.3406 | 0.3894 | global_fallback (n_correct=3 < 4) |
| `cek_ketersediaan` | 0.25 | 0.45 | 6 | 4 | 0.4572 | 0.4602 | validation_dist (n=4) |
| `komplain` | 0.25 | 0.49 | 6 | 5 | 0.4616 | 0.4893 | validation_dist (n=5) |
| `lainnya` | 0.25 | 0.45 | 6 | 6 | 0.4726 | 0.5703 | fallback_class |
| `sapaan` | 0.25 | 0.45 | 6 | 5 | 0.551 | 0.5569 | validation_dist (n=5) |
| `status_pembayaran` | 0.25 | 0.57 | 6 | 6 | 0.5674 | 0.5746 | validation_dist (n=6) |
| `tanya_fasilitas` | 0.25 | 0.60 | 7 | 5 | 0.6348 | 0.6398 | validation_dist (n=5) |
| `tanya_harga` | 0.25 | 0.48 | 7 | 6 | 0.4223 | 0.4835 | validation_dist (n=6) |
| `tanya_lokasi_jam` | 0.25 | 0.45 | 6 | 2 | 0.3843 | 0.4226 | global_fallback (n_correct=2 < 4) |
| `ubah_jadwal` | 0.25 | 0.45 | 6 | 4 | 0.5197 | 0.5554 | validation_dist (n=4) |

## 7. Evaluasi Set Uji OOD Independen (34 Kalimat, Direct ML + Guardrail Domain-Anchor)

- **Tangkapan Langsung ML (`fallback`/`clarification`)**: **34/34 (100.00%)**

## 8. Uji Probe Parafrase 5 Pola Kesalahan Gaya Chat (5/5)

| Kalimat Probe | Target | Prediksi | Confidence | Route | Status |
|---|---|---|---:|---|---|
| `"ongkos sewa pagi lbh hemat ga kak?"` | `tanya_harga` | `tanya_harga` | 0.7994 | `faq` | **LULUS** |
| `"bantu lock jadwal main rabu mlm jm 8 ya min"` | `booking` | `booking` | 0.7292 | `action` | **LULUS** |
| `"sy mw pndah slot main ke jam 9 malem min"` | `ubah_jadwal` | `ubah_jadwal` | 0.8723 | `action` | **LULUS** |
| `"gmn prosedur ngebatalin bokingan yg udah masuk?"` | `batalkan_booking` | `batalkan_booking` | 0.8593 | `action` | **LULUS** |
| `"rumput lapangannya udah tipis banget sering bikin jatuh"` | `komplain` | `komplain` | 0.8791 | `action` | **LULUS** |

> **Status Promotion Gate:** `True` — Macro-F1 Test Baku: 0.8388 (min 0.8312, Tahap 1=0.8412); Akurasi Set Gaya Chat: 96.00% -> 100.00% (min 90.00%); Probe Parafrase 5/5: `True`.
