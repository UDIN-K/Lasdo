# Laporan Evaluasi & Perbandingan Model Intent Classification — Lasdo Family Futsal

- **Tanggal Training**: 2026-12-04T07:33:34.619967+00:00
- **Model Terpilih (Macro-F1 Test Tertinggi)**: **LinearSVC + CalibratedClassifierCV**
- **Dataset**: 395 sampel unik ter-normalisasi (dari 396 sampel mentah, 11 intent, sumber sintetis terkurasi)
- **Skema Split**: Stratified **70% Train (276) / 15% Validation (59) / 15% Test (60)** + **5-Fold Stratified CV** pada Train
- **Ambang Routing Terpilih**: `T_low = 0.35` (fallback), `T_high = 0.45` (eksekusi langsung; di antara keduanya = `clarification`)

## 1. Konfigurasi Preprocessing

- **Case Folding**: Ya (`str.lower()`)
- **Entity Masking**: `__booking_code__, __phone_number__, __time__, __date__`
- **Normalisasi Slang**: 63 entri + normalisasi frasa (`di mana` -> `dimana`)
- **Stopword Removal**: Selektif (53 stopword netral dihapus; 79 kata tanya/negasi/domain dipertahankan)
- **Stemming**: `PySastrawi (StemmerFactory)` (placeholder `__...__` dilewati)
- **Ekstraksi Fitur**: `TfidfVectorizer(ngram_range=(1, 2), analyzer='word', sublinear_tf=True)` (tanpa char 3-gram mentah)

## 2. Tabel Perbandingan 3 Model (Test Set 15% & 5-Fold CV)

| Model | CV Macro-F1 (Train) | Accuracy | Macro-Precision | Macro-Recall | Macro-F1 | Weighted-F1 | Latensi (ms/pesan) |
|---|---:|---:|---:|---:|---:|---:|---:|
| LinearSVC + CalibratedClassifierCV **(Terpilih)** | 0.6456 ± 0.0364 | 81.67% | 0.8355 | 0.8182 | **0.8072** | 0.8037 | 0.1959 |
| Logistic Regression (Multinomial) | 0.6470 ± 0.0574 | 80.00% | 0.8214 | 0.8000 | **0.7819** | 0.7811 | 0.0332 |
| Multinomial Naive Bayes | 0.5981 ± 0.0232 | 70.00% | 0.6544 | 0.7030 | **0.6693** | 0.6696 | 0.0305 |

## 3. Metrik Per Kelas — Model Terpilih

| Intent | Precision | Recall | F1-Score | Support |
|---|---:|---:|---:|---:|
| `batalkan_booking` | 1.0000 | 1.0000 | 1.0000 | 5 |
| `booking` | 0.7500 | 0.5000 | 0.6000 | 6 |
| `cek_ketersediaan` | 0.8333 | 1.0000 | 0.9091 | 5 |
| `komplain` | 1.0000 | 0.4000 | 0.5714 | 5 |
| `lainnya` | 0.8333 | 0.8333 | 0.8333 | 6 |
| `sapaan` | 0.8571 | 1.0000 | 0.9231 | 6 |
| `status_pembayaran` | 0.8333 | 1.0000 | 0.9091 | 5 |
| `tanya_fasilitas` | 0.6667 | 0.6667 | 0.6667 | 6 |
| `tanya_harga` | 0.7500 | 0.6000 | 0.6667 | 5 |
| `tanya_lokasi_jam` | 0.6667 | 1.0000 | 0.8000 | 6 |
| `ubah_jadwal` | 1.0000 | 1.0000 | 1.0000 | 5 |

## 4. Confusion Matrix Model Terpilih (Baris = Aktual, Kolom = Prediksi)

| Aktual \ Pred | batalkan | booking | cek_kete | komplain | lainnya | sapaan | status_p | tanya_fa | tanya_ha | tanya_lo | ubah_jad |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `batalkan_booking` | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `booking` | 0 | 3 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `cek_ketersediaan` | 0 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `komplain` | 0 | 0 | 0 | 2 | 1 | 0 | 0 | 1 | 0 | 1 | 0 |
| `lainnya` | 0 | 0 | 0 | 0 | 5 | 0 | 1 | 0 | 0 | 0 | 0 |
| `sapaan` | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 | 0 | 0 |
| `status_pembayaran` | 0 | 0 | 0 | 0 | 0 | 0 | 5 | 0 | 0 | 0 | 0 |
| `tanya_fasilitas` | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 4 | 1 | 0 | 0 |
| `tanya_harga` | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 1 | 0 |
| `tanya_lokasi_jam` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 6 | 0 |
| `ubah_jadwal` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 5 |

## 5. Analisis Salah Klasifikasi pada Test Set

- `"parkir beranta tidak ada jaga"` — Aktual: `komplain`, Prediksi: `tanya_fasilitas` (63.5%)
- `"ukur lapang berapa meter"` — Aktual: `tanya_fasilitas`, Prediksi: `tanya_harga` (45.8%)
- `"berapa biaya sewa lapang jam"` — Aktual: `tanya_harga`, Prediksi: `booking` (45.1%)
- `"lantai licin bahaya"` — Aktual: `komplain`, Prediksi: `lainnya` (41.1%)
- `"tugas datang lambat buka lapang"` — Aktual: `komplain`, Prediksi: `tanya_lokasi_jam` (60.5%)
- `"reservasi lapang acara komunitas"` — Aktual: `booking`, Prediksi: `tanya_fasilitas` (40.1%)
- `"booking sparing lusa malam"` — Aktual: `booking`, Prediksi: `cek_ketersediaan` (39.3%)
- `"transfer rekening mana mau bayar"` — Aktual: `tanya_harga`, Prediksi: `tanya_lokasi_jam` (45.5%)
- `"pesan tempat turnamen kantor"` — Aktual: `booking`, Prediksi: `tanya_lokasi_jam` (30.2%)
- `"fasilitas apa kakak"` — Aktual: `tanya_fasilitas`, Prediksi: `sapaan` (50.8%)
- `"tulis kode python bubble sort"` — Aktual: `lainnya`, Prediksi: `status_pembayaran` (54.1%)

## 6. Penentuan Ambang Routing (`T_low` & `T_high`)

- **Alasan**: Dipilih T_low=0.35 dan T_high=0.45 dari optimasi skor komposit pada validation set (N=59). Confidence di bawah 0.35 (atau kelas 'lainnya') diarahkan ke fallback guardrail; rentang [0.35, 0.45) memicu rute klarifikasi top-3 agar kesalahan tidak langsung mengeksekusi aksi; dan confidence >= 0.45 mengeksekusi FAQ/aksi langsung.
- **Statistik Validation Set**: In-domain benar (N=36): min=0.2604, p10=0.4067, median=0.6526; In-domain salah (N=17): max=0.6937.

> Catatan: Setelah evaluasi 70/15/15 selesai, pipeline pemenang dilatih ulang pada 100% dataset `backend/data/intents.json` dan disimpan ke `ml-service/artifacts/intent_pipeline.joblib` untuk penyajian FastAPI.
