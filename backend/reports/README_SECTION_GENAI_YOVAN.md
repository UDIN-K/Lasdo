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

- **Sumber Dataset (`v2.1.0`):** Terdiri dari **458 kalimat dasar mentah** (**455 unik** ter-normalisasi, 11 intent) ditambah **185 variasi augmentasi sintetik** (`augmentedExamples` dengan referensi `parentRaw`, **hanya disuntikkan ke split `train`** saat induknya berada di `train`) sehingga total **640 sampel** tersedia. Seluruhnya merupakan **data sintetis yang ditulis dan dikurasi tim A26-CS150 (`isSyntheticData: true`)**, **bukan** log percakapan pelanggan asli UMKM. Detail metode pembuatan, aturan anotasi, dan keterbatasan didokumentasikan pada [`backend/data/README.md`](../data/README.md).
- **Pemeriksaan Keseimbangan Kelas (Sampel Dasar):** Distribusi sampel dasar antar 11 kelas **seimbang** (`38` hingga `46` sampel per intent; rasio kelas terbanyak terhadap tersedikit = `46 / 38 ≈ 1.21`), dan jumlah augmentasi dibatasi maksimal 20 variasi per intent:
  - `tanya_harga` (46), `tanya_fasilitas` (46), `cek_ketersediaan` (43), `booking` (42), `komplain` (42), `lainnya` (42), `status_pembayaran` (40), `sapaan` (39 dedup / 42 mentah), `tanya_lokasi_jam` (39), `ubah_jadwal` (38), `batalkan_booking` (38).

## 4. Pipeline Preprocessing

Didefinisikan konsisten untuk pelatihan dan inferensi pada [`ml-service/preprocess.py`](../../ml-service/preprocess.py):
1. **Case folding** (`str.lower()`).
2. **Entity masking & normalisasi slang**: normalisasi frasa (`di mana` → `dimana`) dan **`SLANG_MAP` 293 entri** (singkatan tanpa vokal seperti `brp/brpa`, `lpangan`, `nywa`, `bsok`, `mlm`, `resedul`, `btl`, `pke`, `byr`, serta netralisasi partikel chat seperti `dong`, `sih`, `nih`) dijalankan lebih dulu sebelum *regex* tanggal/jam berbasis kata (`bsok`, `jm 7 mlm`) agar placeholder `__booking_code__`, `__phone_number__`, `__time__`, dan `__date__` menangkap singkatan chat dengan konsisten.
3. **Stopword removal selektif**: menghapus **58** stopword netral sambil **mempertahankan 95 kata tanya, negasi, dan kata kunci domain** (seperti `berapa`, `kapan`, `dimana`, `tidak`, `bisa`, `batal`, `sudah`, `ramai`, `sepi`, `bersih`, `kotor`, `uang`, `sewa`).
4. **Stemming Bahasa Indonesia** menggunakan **PySastrawi** (`StemmerFactory`, melewati token placeholder `__...__`).
5. **Ekstraksi Fitur `FeatureUnion`**: penggabungan **`word` unigram+bigram (`ngram_range=(1, 2)`, bobot `1.0`)** dan **`char_wb` (`ngram_range=(3, 5)`, `min_df=2`, bobot `0.5`)** untuk ketahanan terhadap *typo* ringan yang tidak masuk `SLANG_MAP`. Pada API inferensi (`ml-service/app.py`), pengecekan fitur dikenal (`has_known_feature`) tetap memeriksa sub-vectorizer `word` agar string acak seperti `"asdfghjkl"` tidak lolos guardrail hanya karena kecocokan subword `char_wb`.

## 5. Perbandingan 3 Model, Alasan Pemilihan & Hasil Uji F1

Sampel dasar ter-deduplikasi (455 sampel) dibagi secara *stratified* dengan `seed=42` menjadi **70% Train (318 dasar + 128 augmentasi = 446)**, **15% Validation (68)**, dan **15% Test (69)**, disertai **5-Fold Stratified Cross-Validation** pada data latih. Konfigurasi lama (`Word Only 1-2` tanpa augmentasi) dibanding konfigurasi baru (`FeatureUnion + Augmentasi`) pada split uji yang identik dirangkum di bawah ini (lengkap di [`backend/reports/intent_evaluation.md`](./intent_evaluation.md)):

| Konfigurasi Fitur | Model | CV Macro-F1 (Train) | Accuracy (Test) | Macro-P | Macro-R | **Macro-F1 (Test)** | Weighted-F1 | Latensi (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6934 ± 0.0391 | 84.06% | 0.8484 | 0.8381 | 0.8381 | 0.8380 | 0.0265 |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6880 ± 0.0461 | 82.61% | 0.8391 | 0.8251 | 0.8263 | 0.8248 | 0.1404 |
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 ± 0.0312 | 71.01% | 0.7244 | 0.7056 | 0.6929 | 0.6930 | 0.0264 |
| **FeatureUnion (Word 1-2 + CharWB 3-5)** | **LinearSVC + CalibratedClassifierCV *(Terpilih)*** | **0.8222 ± 0.0402** | **84.06%** | **0.8503** | **0.8433** | **0.8412** | **0.8383** | 0.2390 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7773 ± 0.0374 | 78.26% | 0.7912 | 0.7788 | 0.7797 | 0.7796 | 0.0931 |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7204 ± 0.0239 | 66.67% | 0.6650 | 0.6675 | 0.6465 | 0.6441 | 0.0887 |

- **Alasan Pemilihan Model:** **`LinearSVC + CalibratedClassifierCV` dengan `FeatureUnion (Word 1-2 + CharWB 3-5)`** terpilih karena meraih **CV Macro-F1 tertinggi (`0.8222`)**, **Test Macro-F1 tertinggi (`0.8412`)**, dan **Test Accuracy `84.06%`** sekaligus lolos *Promotion Gate* dibanding konfigurasi lama terbaik (`0.8381`). Pembungkusan `CalibratedClassifierCV(cv=5, method="sigmoid")` menjaga keluaran probabilitas `[0, 1]` yang terkalibrasi, dengan latensi inferensi tetap sub-milidetik (`0.2390 ms/pesan`).
- **Dampak `FeatureUnion` & Uji Gaya Chat Independen (50 Kalimat, `chat_style_test.json`):** Pada set uji gaya chat WhatsApp/DM dengan 0% tumpang tindih dengan data latih, model baru meningkatkan akurasi dari **84.00% (42/50, Macro-F1 `0.8301`)** menjadi **90.00% (45/50, Macro-F1 `0.9040`)**, dengan lonjakan pada `batalkan_booking` (`1/4` → `3/4`) dan `tanya_lokasi_jam` (`3/4` → `4/4`).
- **Pengujian End-to-End & Regresi Tahap 1:** Pengujian E2E awal (`POST /api/chatbot`) mencapai **11/11 kasus uji audit**, **10/10 pertanyaan di luar konteks**, dan **3/3 kasus input kosong**. Uji regresi Tahap 1 langsung ke FastAPI (`ml-service/regression_test.py`) mencapai **11/11 audit**, **15/15 gaya chat + typo**, **1/1 input kosong (HTTP 400)**, dan **8/10 OOD langsung** (total `35/37`; `"Harga bitcoin hari ini berapa?"` ditahan di guardrail topik Node saat melewati `/api/chatbot`, sedangkan `"Bagaimana cara memperbaiki kulkas rusak?"` menjadi keterbatasan kata kunci tersisa; lihat [`chatbot_test_results.md`](./chatbot_test_results.md)).

## 6. Penentuan Ambang Routing (`T_low` & `T_high`)

Penyetelan ambang dilakukan via optimasi skor komposit pada **Validation Set (`N = 68`)** (`In-domain benar N = 52: min = 0.3024, p10 = 0.4516, median = 0.6468`; `In-domain salah N = 10: max = 0.8017`). Ambang terpilih adalah **`T_low = 0.25`** dan **`T_high = 0.45`**:
- Confidence `< 0.25` atau intent `lainnya` diarahkan ke `fallback` (guardrail tolak sopan).
- Confidence di `[0.25, 0.45)` memicu `clarification` (menawarkan top-3 kandidat intent).
- Confidence `>= 0.45` melakukan eksekusi rute langsung (`faq` atau `action`).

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
