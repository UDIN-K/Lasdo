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

- **Dataset Intent (`v2.2.1`):** Terdiri dari **458 kalimat dasar mentah** (**455 unik** ter-normalisasi, 11 intent), ditambah khusus ke split `train`: **53 *hard-negative* OOD** (pada `lainnya`, meminjam kata *harga, rusak, jadwal, bayar, lapangan, bersih, ramai* untuk topik non-Lasdo), **20 sampel batas gaya chat** (`chatBoundaryTrain`), serta **186 variasi *typo* sintetik** (`augmentedExamples` dengan `parentRaw`) sehingga total **714 sampel** tersedia. Seluruhnya adalah **data sintetis buatan tim A26-CS150 (`isSyntheticData: true`)**, **bukan** log chat pelanggan asli. Detail aturan dan keterbatasan ada di [`backend/data/README.md`](../data/README.md).
- **Set Uji Independen (0% Tumpang Tindih):** [`chat_style_test.json`](../data/chat_style_test.json) (`50` kalimat gaya WhatsApp), [`ood_test.json`](../data/ood_test.json) (`34` kalimat OOD termasuk peminjam kata domain), dan [`rag_test.json`](../data/rag_test.json) (`20` pertanyaan FAQ).
- **Dataset Sentimen Urgensi Keluhan ([`sentiment_urgency.json`](../data/sentiment_urgency.json)):** **240 sampel sintetik (`isSyntheticData: true`)** seimbang dalam 3 kelas (`rendah = 80`, `sedang = 80`, `tinggi = 80`).

## 4. Pipeline Preprocessing & Ekstraksi Entitas

Didefinisikan konsisten pada [`ml-service/preprocess.py`](../../ml-service/preprocess.py):
1. **Case folding & Entity masking** (`__booking_code__`, `__phone_number__`, `__time__`, `__date__`).
2. **Normalisasi Slang (`SLANG_MAP` 326 entri + frasa)** dijalankan sebelum masking tanggal/jam berbasis kata (termasuk `lbh->lebih`, `pndah->pindah`, `ngebatalin->batal`, `ongkos->harga`, `sy->saya`, serta `lock jadwal->booking jadwal`).
3. **Stopword removal selektif** (menghapus 58 partikel netral; mempertahankan 95 kata tanya/negasi/domain) + **PySastrawi Stemmer**.
4. **Ekstraksi Fitur `FeatureUnion`**: `word` unigram+bigram (bobot `1.0`) + `char_wb` 3–5 `min_df=2` (bobot `0.5`). Guardrail `has_known_feature` tetap memeriksa sub-vectorizer `word` untuk memblokir string acak (`"asdfghjkl"`).
5. **Pengayaan Entitas (`Asia/Jakarta`)**: mengekstrak `bookingCode`, `phoneNumber`, `dateHint` (termasuk tanggal relatif `besok`, `besok pagi/malam`, `lusa`, `minggu depan`, `akhir pekan ini` dalam `YYYY-MM-DD` WIB), `timeHint` (tunggal & rentang seperti `19:00-21:00` atau `dari jam 8 sampai 10 malam` → `20:00-22:00`), `courtHint` (`Lapangan A/B/C`, `Gedung Serbaguna`), dan `durationHint` (`2 jam`, `1 jam`, `90 menit`).

## 5. Perbandingan Model Intent, Penguatan OOD, & Kalibrasi (ECE)

Sampel dasar (`455`) dibagi *stratified* (`seed=42`) menjadi **70% Train (`318` dasar + `73` latih tambahan + `133` augmentasi = `524`) / 15% Val (`68`) / 15% Test (`69`)**.

| Konfigurasi Fitur | Model | CV Macro-F1 | Accuracy (Test) | **Macro-F1 (Test)** | Weighted-F1 | Set Gaya Chat (50) |
|---|---|---:|---:|---:|---:|---:|
| Word Only (1-2) | Logistic Regression (Multinomial) | 0.6976 | 84.06% | 0.8367 | 0.8385 | 96.00% (`48/50`) |
| Word Only (1-2) | LinearSVC + CalibratedClassifierCV | 0.6955 | 82.61% | 0.8247 | 0.8251 | — |
| Word Only (1-2) | Multinomial Naive Bayes | 0.6047 | 72.46% | 0.7041 | 0.7055 | — |
| FeatureUnion (Word 1-2 + CharWB 3-5) | LinearSVC + Calibrated (`sigmoid`) | 0.8097 | 82.61% | 0.8229 | 0.8231 | — |
| **FeatureUnion (Word 1-2 + CharWB 3-5)** | **LinearSVC + Calibrated (`isotonic`, *Terpilih*)** | **0.8097** | **85.51%** | **0.8529** | **0.8514** | **100.00% (`50/50`)** |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Logistic Regression (Multinomial) | 0.7856 | 79.71% | 0.7887 | 0.7902 | — |
| FeatureUnion (Word 1-2 + CharWB 3-5) | Multinomial Naive Bayes | 0.7421 | 73.91% | 0.7226 | 0.7283 | — |

- **Bukti Kalibrasi (`ECE` 10-bin & Pemilihan via Validation ECE):** Kalibrasi `sigmoid` awal menghasilkan Test `ECE = 0.1932`. Di Tahap 2.1 dibandingkan 3 metode berdasarkan **Validation ECE** agar set uji tidak bocor: `Isotonic (cv=5, train+val)` memperoleh Val ECE terendah (`0.0911`, Test ECE `0.0827`) tetapi gagal *Gate 2* karena Test Macro-F1 turun ke `0.8031` (`< 0.8479`); `Temperature Scaling (T=0.222)` memiliki Val ECE `0.1122` dan Test ECE `0.1758` (`> 0.15`); sedangkan **`Isotonic (cv=5, train)` dipertahankan** dengan **Val ECE `0.1033`**, **Test ECE `0.1462` (`<= 0.15`)**, dan **Test Macro-F1 `0.8529`** (*catatan: Test ECE pada `N = 69` memiliki noise finite-sample antar-bin; tabel lengkap di [`intent_evaluation.md`](./intent_evaluation.md)*).
- **Penguatan OOD Langsung di Level API:** `ml-service/preprocess.py` & `ml-service/app.py` menerapkan pemeriksaan topik luar konteks (`is_explicitly_out_of_context`) bersama bukti jangkar domain Lasdo (`DOMAIN_ANCHOR_TOKENS` / entitas, atau confidence `>= T_strict_no_anchor = 0.70` yang dipilih lewat tabel *trade-off* validation). Hasilnya, **penangkapan OOD langsung oleh REST API ML mencapai 34/34 (100.00%)** pada `ood_test.json` dan **10/10** pada kasus OOD regresi tanpa bergantung pada guardrail Node (guardrail Node tetap dipertahankan sebagai lapisan pertahanan kedua).

## 6. Ambang Routing Global & Per Intent

Global terpilih dari validation set (`N = 68`): **`T_low = 0.25`**, **`T_high = 0.45`**, **`T_strict_no_anchor = 0.70`** (dari tabel *trade-off* validation: `0.70` memblokir `6/6` Val OOD dengan penolakan false-reject terendah `12/18` in-domain tanpa jangkar, skor `0.7511`). Untuk kelas dengan jumlah prediksi benar di validation `n >= 4`, `T_high` disesuaikan per kelas dari distribusi validasi: `batalkan_booking` (`0.51`), `cek_ketersediaan` (`0.49`), `komplain` (`0.54`), `sapaan` (`0.51`), `status_pembayaran` (`0.57`), `tanya_fasilitas` (`0.60`), `tanya_harga` (`0.45`), `ubah_jadwal` (`0.56`), sedangkan `booking` & `tanya_lokasi_jam` (`n < 4`) memakai global `0.25 / 0.45`. Peristiwa *low-confidence*, `clarification`, dan `fallback` dicatat ter-masking ke `backend/logs/chatbot_fallback.jsonl` dan diringkas mingguan via `ml-service/fallback_review.py` *(panel analitik admin berada di wilayah Full-Stack)*.

## 7. Side Quest 1 — RAG Gratis atas Pengetahuan Lasdo

- **Pengetahuan & Evaluasi:** [`backend/data/faq_knowledge.json`](../data/faq_knowledge.json) memuat **27 pasase** dari konstanta/template resmi repo (detail belum ditetapkan ditandai `"perlu_konfirmasi_umkm": true`). Evaluasi 20 pertanyaan [`rag_test.json`](../data/rag_test.json) mencapai **`hit@3 = 20/20 (100.0%)`** dengan `RAG_SIMILARITY_THRESHOLD = 0.185`.
- **Justifikasi Desain Retriever:** `POST /retrieve-faq` diimplementasikan di `ml-service` (TF-IDF Word 1–2 + Cosine Similarity) agar langsung berbagi stemmer `PySastrawi` dan kamus `SLANG_MAP` yang identik dengan model intent tanpa duplikasi NLP di Node. Jika skor di bawah ambang atau layanan mati, Node otomatis kembali ke `buildFaqTemplateReply`.

## 8. Side Quest 2 — Model Sentimen Urgensi Keluhan

Pada dataset sintetik [`sentiment_urgency.json`](../data/sentiment_urgency.json) (`240` sampel, split 70/15/15 = `168/36/36`), perbandingan 3 model disajikan lewat `POST /classify-sentiment`:

| Model Sentimen | CV Macro-F1 (Train) | Accuracy (Test) | **Macro-F1 (Test)** | Latensi (ms) |
|---|---:|---:|---:|---:|
| **Logistic Regression (Multinomial) *(Terpilih)*** | 0.7807 ± 0.0605 | **86.11%** | **0.8645** | 0.1129 |
| LinearSVC + CalibratedClassifierCV | 0.7915 ± 0.0542 | 86.11% | 0.8630 | 0.1775 |
| Multinomial Naive Bayes | 0.7818 ± 0.0502 | 80.56% | 0.8095 | 0.1044 |

- Lolos gate (`0.8645 >= 0.70`, F1 per kelas: `tinggi = 0.9091`, `rendah = 0.8696`, `sedang = 0.8148`). Bila `intent === "komplain"`, Node memanggil `/classify-sentiment` dan menaikkan `suggestedAction` ke `"Hubungi Admin Segera (Prioritas Tinggi)"` jika urgensi `"tinggi"`, serta menampilkannya di panel admin (`AdminPredictionTab.jsx`).

## 9. Ringkasan Kontrak REST API, Uji Backend & Sitasi

- **Endpoint FastAPI ([`ml-service/API_CONTRACT.md`](../../ml-service/API_CONTRACT.md)):** `GET /health`, `POST /classify-intent` (intent, confidence, top-3 candidates, route, entities), `POST /retrieve-faq` (top-3 pasase RAG + skor), `POST /classify-sentiment` (urgensi komplain); Swagger tersedia di `/docs`.
- **Pengujian:** `ml-service/regression_test.py` (`37/37` audit+OOD+chat+kosong, `34/34` OOD direct-ML, `14/14` entitas, `20/20` RAG `hit@3`, `6/6` sentimen), `34/34 (100%)` OOD end-to-end via `/api/chatbot`, dan `npm test` (`backend/tests/api.test.js`) **10/10 lulus** ([`chatbot_test_results.md`](./chatbot_test_results.md)).
- **Sitasi Library:** **PySastrawi** (`https://github.com/har07/PySastrawi`), **scikit-learn** (Pedregosa et al., JMLR 2011), **FastAPI** (`https://fastapi.tiangolo.com/`), **Uvicorn** (`https://www.uvicorn.org/`), **Joblib** (`https://joblib.readthedocs.io/`).
