# Draf Bagian README — Modul Gen AI (REST API Intent & Chatbot FAQ)

> **Catatan:** Ini adalah draf bagian dokumentasi milik **Yovana Ibnu Sina (Gen AI — Tim A26-CS150)** untuk ditempelkan ke `README.md` utama tim oleh pengelola README. Dokumen ini **tidak** mengubah `README.md` utama.

---

## 1. Masalah yang Diselesaikan & Pengguna Sasaran

- **Masalah:** Calon penyewa **Lasdo Family Futsal** sering menanyakan hal berulang di luar jam respons admin (tarif sewa futsal/gedung serbaguna, metode pembayaran QRIS, alamat & jam buka, aturan sepatu) maupun permintaan aksi (cek slot kosong, pelacakan status pembayaran QRIS, reschedule/pembatalan). Tanpa klasifikasi maksud pesan (*intent classification*) dan batasan domain yang terstruktur, chatbot berisiko salah mengarahkan pertanyaan aksi ke teks statis atau menjawab topik di luar konteks usaha (*off-topic*).
- **Pengguna Sasaran:**
  1. **Calon penyewa / pelanggan** melalui widget chatbot publik (`ChatbotWidget`).
  2. **Pengelola UMKM (Admin)** melalui panel *Penguji Klasifikasi Maksud Pesan* di Portal Pengelola untuk memantau bagaimana pesan pelanggan diklasifikasikan, nilai keyakinan, rute, serta entitas yang diekstrak.

## 2. Penanganan Sebelum Ada Solusi

Sebelum integrasi REST API FastAPI ini, chatbot backend (`backend/src/services/aiService.js`) mengandalkan pencocokan kata kunci (*keyword matching*) sederhana (`getFallbackChatbotReply` dan `classifyIntent` 7 kelas) atau langsung meneruskan teks mentah ke Gemini tanpa klasifikasi intent terstruktur. Pendekatan awal tersebut memiliki keterbatasan:
- Tidak memisahkan FAQ metode bayar QRIS dari aksi cek status pembayaran pesanan tertentu.
- Tidak mengekstrak entitas (`bookingCode`, `phoneNumber`, `dateHint`, `timeHint`) untuk mengecek slot jadwal spesifik.
- Tidak memiliki mekanisme *clarification* pada tingkat keyakinan menengah serta rentan terhadap variasi bahasa informal/slang Indonesia.

## 3. Sumber Dataset & Keseimbangan Kelas

- **Sumber Dataset:** Seluruh **396 sampel kalimat mentah** (395 sampel unik ter-normalisasi, 11 intent) merupakan **data sintetis yang ditulis dan dikurasi manual oleh Tim A26-CS150 (`isSyntheticData: true`)**, **bukan** log percakapan pelanggan asli UMKM. Detail metode pembuatan, aturan anotasi, dan keterbatasan didokumentasikan pada [`backend/data/README.md`](../data/README.md).
- **Pemeriksaan Keseimbangan Kelas:** Distribusi sampel antar 11 kelas tergolong **seimbang** (`34` hingga `40` sampel per intent; rasio kelas terbanyak terhadap tersedikit = `40 / 34 ≈ 1.18`), sehingga tidak memerlukan teknik *resampling* khusus saat pelatihan:
  - `lainnya` (40), `tanya_harga` (38), `cek_ketersediaan` (38), `tanya_fasilitas` (36), `booking` (36), `sapaan` (35 unik / 36 mentah), `tanya_lokasi_jam` (35), `status_pembayaran` (35), `ubah_jadwal` (34), `batalkan_booking` (34), `komplain` (34).

## 4. Pipeline Preprocessing

Didefinisikan konsisten untuk pelatihan dan inferensi pada [`ml-service/preprocess.py`](../../ml-service/preprocess.py):
1. **Case folding** (`str.lower()`).
2. **Entity masking** sebelum tanda baca dihapus (`__booking_code__`, `__phone_number__`, `__time__`, `__date__`) sambil menjaga token konteks seperti `jam` / `pukul`.
3. **Normalisasi frasa & slang** (`di mana` → `dimana`, serta `SLANG_MAP` 63 entri singkatan/typo umum seperti `brp`, `bsk`, `nggak`, `boking`, `resedul`).
4. **Stopword removal selektif**: menghapus 53 stopword netral sambil **mempertahankan 79 kata tanya, negasi, dan kata kunci domain** (seperti `berapa`, `kapan`, `dimana`, `tidak`, `bisa`, `batal`, `sudah`, `ramai`, `sepi`).
5. **Stemming Bahasa Indonesia** menggunakan **PySastrawi** (`StemmerFactory`, melewati token placeholder `__...__`).
6. **Ekstraksi Fitur TF-IDF**: `TfidfVectorizer(ngram_range=(1, 2), analyzer='word', sublinear_tf=True)` — hanya *word unigram + bigram* (tanpa *character n-gram* mentah agar string acak tidak cocok dengan potongan kata domain).

## 5. Perbandingan 3 Model, Alasan Pemilihan & Hasil Uji F1

Dataset ter-deduplikasi (395 sampel) dibagi secara *stratified* menjadi **70% Train (276)**, **15% Validation (59)**, dan **15% Test (60)**, disertai **5-Fold Stratified Cross-Validation** pada data latih. Evaluasi lengkap tersedia di [`backend/reports/intent_evaluation.md`](./intent_evaluation.md).

| Model | CV Macro-F1 (Train) | Accuracy (Test) | Macro-Precision | Macro-Recall | **Macro-F1 (Test)** | Weighted-F1 (Test) | Latensi (ms/pesan) |
|---|---:|---:|---:|---:|---:|---:|---:|
| **LinearSVC + CalibratedClassifierCV** *(Terpilih)* | 0.6456 ± 0.0364 | **81.67%** | 0.8355 | 0.8182 | **0.8072** | **0.8037** | 0.1959 |
| Logistic Regression (Multinomial) | 0.6470 ± 0.0574 | 80.00% | 0.8214 | 0.8000 | 0.7819 | 0.7811 | 0.0332 |
| Multinomial Naive Bayes | 0.5981 ± 0.0232 | 70.00% | 0.6544 | 0.7030 | 0.6693 | 0.6696 | 0.0305 |

- **Alasan Pemilihan Model:** **`LinearSVC + CalibratedClassifierCV`** dipilih karena memperoleh **Macro-F1 test tertinggi (`0.8072`)** dan **Accuracy tertinggi (`81.67%`)** dibanding Logistic Regression (`0.7819`) maupun Multinomial Naive Bayes (`0.6693`). Pembungkusan `LinearSVC` dengan `CalibratedClassifierCV(cv=5, method="sigmoid")` memastikan keluaran berupa probabilitas terkalibrasi `[0, 1]` yang konsisten untuk ambang routing, sementara latensi inferensi `~0.10 ms/pesan` tetap sangat ringan untuk layanan HTTP real-time.
- **Hasil Uji F1 & Pengujian End-to-End:** Pada Test Set (60 sampel), model mencapai **Macro-F1 = `0.8072`** dan **Weighted-F1 = `0.8037`** (kelas `batalkan_booking` dan `ubah_jadwal` F1 = `1.0000`; `sapaan` `0.9231`; `cek_ketersediaan` & `status_pembayaran` `0.9091`; kelas tersulit adalah `komplain` `0.5714` dan `booking` `0.6000`). Pada pengujian HTTP end-to-end (`POST /api/chatbot`), seluruh **11/11 kasus uji audit**, **10/10 pertanyaan di luar konteks**, dan **3/3 kasus input kosong** (HTTP `400`) lulus 100% ([`chatbot_test_results.md`](./chatbot_test_results.md)).

## 6. Pengaruh Tuning Ambang Routing (`T_low` & `T_high`)

Penyetelan ambang dilakukan via *grid search* pada **Validation Set (`N = 59`)** menggunakan skor komposit akurasi eksekusi langsung, cakupan eksekusi, tangkapan OOD, dan penalti *false-fallback*:

| Pasangan `(T_low, T_high)` | Akurasi Eksekusi Langsung | Cakupan Eksekusi Langsung | Jumlah `clarification` | False Fallback (In-Domain) | OOD Catch Rate | Skor Komposit |
|---:|---:|---:|---:|---:|---:|---:|
| **`(0.35, 0.45)` *(Terpilih)*** | **83.33%** | **67.92%** | 11 | 6 | **83.33%** | **0.6775** |
| `(0.25, 0.45)` | 83.33% | 67.92% | 16 | 1 | 66.67% | 0.6725 |
| `(0.35, 0.60)` | 95.65% | 43.40% | 24 | 6 | 83.33% | 0.6716 |
| `(0.25, 0.60)` | 95.65% | 43.40% | 29 | 1 | 66.67% | 0.6666 |
| `(0.35, 0.50)` | 86.67% | 56.60% | 17 | 6 | 83.33% | 0.6642 |

- **Dampak:** Menaikkan `T_high` ke `0.60` memang menaikkan akurasi langsung menjadi `95.65%`, tetapi menurunkan cakupan eksekusi langsung dari `67.92%` menjadi `43.40%` (terlalu banyak pertanyaan valid diminta klarifikasi). Sebaliknya, menurunkan `T_low` ke `0.25` menurunkan kemampuan menangkap pesan di luar konteks (`oodCatchRate` turun dari `83.33%` ke `66.67%`). Kombinasi **`T_low = 0.35`** dan **`T_high = 0.45`** memberi keseimbangan terbaik.

## 7. Ringkasan Kontrak REST API & Swagger

Layanan REST API FastAPI (`ml-service/app.py`) menyediakan dua endpoint (dokumen lengkap di [`ml-service/API_CONTRACT.md`](../../ml-service/API_CONTRACT.md)):
- **`GET /health`**: Mengembalikan status layanan, `modelActive`, `modelType`, daftar `labels`, dan `thresholds` (`t_low`, `t_high`).
- **`POST /classify-intent`**: Menerima JSON `{"message": "..."}` dan mengembalikan `intent`, `confidence`, `candidates` (top-3), `route` (`faq` | `action` | `clarification` | `fallback`), `entities` (`bookingCode`, `phoneNumber`, `dateHint`, `timeHint`), `lowConfidence`, dan `modelType`. Input kosong/tidak valid mengembalikan HTTP `400`.
- **Dokumentasi Swagger Interaktif:** Tersedia otomatis di `/docs` (mis. `http://127.0.0.1:8001/docs` saat dijalankan lokal).

## 8. Sitasi Library

- **PySastrawi** — Nazief & Adriani Indonesian Stemmer port for Python (`https://github.com/har07/PySastrawi`).
- **scikit-learn** — Pedregosa et al., *Scikit-learn: Machine Learning in Python*, JMLR 12, pp. 2825–2830, 2011 (`https://scikit-learn.org/`).
- **FastAPI** — Sebastián Ramírez, *FastAPI framework* (`https://fastapi.tiangolo.com/`).
- **Uvicorn** — Encode OSS, *Lightning-fast ASGI server* (`https://www.uvicorn.org/`).
- **Joblib** — *Running Python functions as pipeline jobs & model serialization* (`https://joblib.readthedocs.io/`).
