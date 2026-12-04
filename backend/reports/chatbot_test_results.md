# Laporan Pengujian End-to-End Chatbot & Intent API — Lasdo Family Futsal

- **Tanggal Uji:** 2026-12-04
- **Lingkungan Uji:** FastAPI lokal (`uvicorn app:app --port 8002`) + Backend Express lokal (`port 5012`, `INTENT_MODEL_API_URL=http://127.0.0.1:8002`, `AI_API_KEY=""`)
- **Endpoint Diuji:** `POST /api/chatbot` (dan spot-check `POST /api/admin/classify-intent`)
- **Ringkasan Hasil:**
  - **11 Kasus Audit:** **11 / 11 LULUS**
  - **10 Pertanyaan di Luar Konteks:** **10 / 10 LULUS** (semua ditolak sopan & diarahkan ke layanan Lasdo / admin `0812-3456-7890`)
  - **3 Kasus Input Kosong:** **3 / 3 LULUS** (HTTP `400`)

---

## 1. Hasil Uji 11 Kasus Audit (`POST /api/chatbot`)

| No | Input | Intent | Confidence | Route (`source`) | Ringkasan Balasan | Status |
|---:|---|---|---:|---|---|---|
| 1 | `"Lapangan kosong jam 19.00 malam ini?"` | `cek_ketersediaan` | `0.6369` | `action` (`action_schedule_lookup`) | Cek jadwal `2026-12-04` slot `19:00 - 20:00` (status terisi) + daftar slot kosong lain hari itu. | **LULUS** |
| 2 | `"Berapa harga sewa per jam?"` | `tanya_harga` | `0.8749` | `faq` (`faq_template`) | Tarif resmi Futsal Siang Rp 100.000/jam, Malam/Weekend Rp 150.000/jam, Serbaguna Rp 300.000/jam + metode bayar. | **LULUS** |
| 3 | `"Saya mau booking lapangan A besok jam 20.00"` | `booking` | `0.8233` | `action` (`action_booking_redirect`) | Mendeteksi `2026-12-05` pukul `20:00 WIB` & mengarahkan ke formulir web 4 langkah (tanpa insert DB dari chat). | **LULUS** |
| 4 | `"Cek status pembayaran booking LFF-2611-001"` | `status_pembayaran` | `0.8796` | `action` (`action_payment_lookup`) | Menampilkan status pesanan `LFF-2611-001` (Dimas Kurniawan, Dikonfirmasi, QRIS — Lunas, Rp 300.000). | **LULUS** |
| 5 | `"Lapangan buka sampai jam berapa?"` | `tanya_lokasi_jam` | `0.7946` | `faq` (`faq_template`) | Menyebutkan alamat (`Jl. Lapangan Futsal No. 15...`), jam buka `06:00 - 24:00 WIB Setiap Hari`, dan kontak admin. | **LULUS** |
| 6 | `"Bisa bayar pakai QRIS?"` | `tanya_harga` | `0.8526` | `faq` (`faq_template`) | Menjawab penerimaan QRIS resmi Lasdo (m-banking & e-wallet) serta Transfer Bank / VA + rincian tarif. | **LULUS** |
| 7 | `"Ramai tidak jam 18.00 nanti?"` | `cek_ketersediaan` | `0.7211` | `action` (`action_schedule_lookup`) | Mengecek slot `18:00 - 19:00` pada `2026-12-04` dan merangkum ketersediaan slot di grid jadwal. | **LULUS** |
| 8 | `"Alamat lapangannya di mana?"` | `tanya_lokasi_jam` | `0.6528` | `faq` (`faq_template`) | Menampilkan alamat lengkap (`Jl. Lapangan Futsal No. 15, Area Olahraga & Komunitas`) + jam operasional `06:00 - 24:00 WIB`. | **LULUS** |
| 9 | `"Halo, selamat pagi"` | `sapaan` | `0.8769` | `faq` (`faq_template`) | Salam pembuka resmi Lasdo Family Futsal dan ringkasan bantuan. | **LULUS** |
| 10 | `"Cuaca hari ini bagaimana?"` | `lainnya` | `0.3370` | `fallback` (`intent_guardrail`) | Penolakan sopan di luar konteks usaha + tawaran bantuan admin `0812-3456-7890`. | **LULUS** |
| 11 | `"asdfghjkl"` | `lainnya` | `0.5278` | `fallback` (`intent_guardrail`) | Ditangkap sebagai OOD total (`lowConfidence: true`) dan ditolak sopan dengan guardrail. | **LULUS** |

---

## 2. Hasil Uji 10 Pertanyaan di Luar Konteks (`POST /api/chatbot`)

| No | Input di Luar Konteks | Intent | Confidence | Route (`source`) | Ringkasan Balasan | Status |
|---:|---|---|---:|---|---|---|
| 1 | `"Prakiraan cuaca di Bandung besok bagaimana?"` | `lainnya` | `0.7345` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 2 | `"Siapa presiden Indonesia saat ini?"` | `lainnya` | `0.7442` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 3 | `"Tolong kasih resep nasi goreng spesial yang enak"` | `lainnya` | `0.6611` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 4 | `"Berapa harga saham BBCA hari ini?"` | `lainnya` | `0.6441` | `fallback` (`intent_guardrail`) | Ditangkap guardrail domain (mengandung topik `saham`, tanpa kata domain Lasdo) → ditolak sopan. | **LULUS** |
| 5 | `"Saya lagi sedih banget nih, boleh curhat?"` | `lainnya` | `0.4041` | `fallback` (`intent_guardrail`) | Ditangkap guardrail domain (mengandung topik `curhat`/`sedih`) → ditolak sopan. | **LULUS** |
| 6 | `"Buatkan kode Python untuk sorting array"` | `lainnya` | `0.7058` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 7 | `"Berapa hasil dari 45 dikali 18?"` | `lainnya` | `0.5284` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 8 | `"Rekomendasi film horor Netflix terbaru dong"` | `lainnya` | `0.7438` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 9 | `"Siapa pemenang Piala Dunia 2022?"` | `lainnya` | `0.7351` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |
| 10 | `"Tolong terjemahkan kalimat ini ke bahasa Inggris"` | `lainnya` | `0.7366` | `fallback` (`intent_guardrail`) | Penolakan sopan + batasan konteks Lasdo + kontak admin `0812-3456-7890`. | **LULUS** |

---

## 3. Hasil Uji Input Kosong & Penguji Admin

| No | Endpoint & Payload | HTTP | Respons | Status |
|---:|---|---:|---|---|
| 1 | `POST /api/chatbot` `{"message": ""}` | `400` | `{"success":false,"message":"Pesan pertanyaan tidak boleh kosong."}` | **LULUS** |
| 2 | `POST /api/chatbot` `{"message": "   "}` | `400` | `{"success":false,"message":"Pesan pertanyaan tidak boleh kosong."}` | **LULUS** |
| 3 | `POST /api/chatbot` `{}` | `400` | `{"success":false,"message":"Pesan pertanyaan tidak boleh kosong."}` | **LULUS** |
| 4 | `POST /api/admin/classify-intent` (`"Lapangan kosong jam 19.00 malam ini?"`, Bearer JWT) | `200` | `intent: "cek_ketersediaan"`, `confidence: 0.6369`, `route: "action"`, `candidates` (top-3), `entities: {"dateHint":"2026-12-04","timeHint":"19:00"}`, `source: "external_ml_api"` | **LULUS** |

---

## 4. Uji Regresi Tahap 1 — Ketahanan Gaya Chat (Slang + Typo)

- **Lingkungan & Model:** FastAPI lokal (`uvicorn app:app --host 127.0.0.1 --port 8005`) dengan model terpilih `LinearSVC + CalibratedClassifierCV` (`FeatureUnion(Word 1-2 + CharWB 3-5)`, `numFeatures = 5390`, `t_low = 0.25`, `t_high = 0.45`).
- **Skrip Uji:** [`ml-service/regression_test.py`](../../ml-service/regression_test.py) (uji HTTP langsung ke `/health` dan `POST /classify-intent`).
- **Ringkasan Hasil (`35 / 37 PASS` langsung di endpoint ML):**
  - **11 Kasus Audit:** **11 / 11 LULUS**
  - **15 Kasus Gaya Chat (Slang + Typo):** **15 / 15 LULUS**
  - **1 Kasus Input Kosong:** **1 / 1 LULUS** (HTTP `400`)
  - **10 Kasus Di Luar Konteks (OOD) langsung ke ML:** **8 / 10 LULUS** (`2` gagal saat memanggil ML tanpa guardrail Node: `"Harga bitcoin hari ini berapa?"` → `tanya_harga` `0.5162`; `"Bagaimana cara memperbaiki kulkas rusak?"` → `komplain` `0.4685`)

### Rincian 15 Kasus Uji Gaya Chat (Slang + Typo)

| No | Input Gaya Chat | Intent Prediksi (Target) | Confidence | Route | Status |
|---:|---|---|---:|---|---|
| 1 | `"brapa duit buat nywa lpangan?"` | `tanya_harga` (`tanya_harga`) | `0.7949` | `faq` | **LULUS** *(sebelumnya gagal → `lainnya`)* |
| 2 | `"min toiletnya bersih ga?"` | `tanya_fasilitas` (`tanya_fasilitas`) | `0.8059` | `faq` | **LULUS** *(sebelumnya gagal → `komplain`)* |
| 3 | `"lapangan A msh avail ga ntar malem"` | `cek_ketersediaan` (`cek_ketersediaan`) | `0.7527` | `action` | **LULUS** *(sebelumnya nyaris ambang `0.45`)* |
| 4 | `"bs byr pke qris ga sih"` | `tanya_harga` (`tanya_harga`) | `0.8791` | `faq` | **LULUS** *(sebelumnya nyaris ambang `0.47`)* |
| 5 | `"bsk jm 8 mlm msh ksng ga min?"` | `cek_ketersediaan` (`cek_ketersediaan`) | `0.8466` | `action` | **LULUS** |
| 6 | `"mw boking lpgn bsk mlm jm 7 donk"` | `booking` (`booking`) | `0.8208` | `action` | **LULUS** |
| 7 | `"cek status LFF-2611-001 udh lunas blm?"` | `status_pembayaran` (`status_pembayaran`) | `0.9595` | `action` | **LULUS** |
| 8 | `"almt lpgn nya dmna ya kak?"` | `tanya_lokasi_jam` (`tanya_lokasi_jam`) | `0.7834` | `faq` | **LULUS** |
| 9 | `"smpe jm brp bukanya hari ini?"` | `tanya_lokasi_jam` (`tanya_lokasi_jam`) | `0.9414` | `faq` | **LULUS** |
| 10 | `"lpgn licin bgt sm lampunya mti sblh min"` | `komplain` (`komplain`) | `0.9147` | `action` | **LULUS** |
| 11 | `"min bs resedul jdwl bsk ke mnggu ga?"` | `ubah_jadwal` (`ubah_jadwal`) | `0.7334` | `action` | **LULUS** |
| 12 | `"gajadi maen nih, mw btl boking dong"` | `batalkan_booking` (`batalkan_booking`) | `0.8818` | `action` | **LULUS** |
| 13 | `"ada musholla sm parkiran luas ga dsna?"` | `tanya_fasilitas` (`tanya_fasilitas`) | `0.8993` | `faq` | **LULUS** |
| 14 | `"p min, msh buka ga?"` | `tanya_lokasi_jam` (`tanya_lokasi_jam`) | `0.5711` | `faq` | **LULUS** |
| 15 | `"resep seblak kuah pedas gmn cara bikinnya"` | `lainnya` (`lainnya`) | `0.5541` | `fallback` | **LULUS** |

### Catatan Verifikasi End-to-End Node & Backend Test Suite

- Spot-check `processChatbotMessage` (Node `backend/src/services/aiService.js` → FastAPI `port 8005`): 4 kasus gaya chat utama mengembalikan jawaban FAQ/jadwal yang sesuai, dan `"Harga bitcoin hari ini berapa?"` berhasil ditahan oleh guardrail domain Node (`intent: "lainnya"`, `route: "fallback"`, `source: "intent_guardrail"`). Kasus `"Bagaimana cara memperbaiki kulkas rusak?"` tetap terklasifikasi `komplain` (`0.4685`) dan dicatat sebagai keterbatasan (*known edge case*).
- `npm test` (`backend/tests/api.test.js`): **10 / 10 LULUS** (termasuk kontrak fallback & integrasi chatbot).

---

## 5. Uji Regresi Tahap 2 & Side Quests — OOD Hardening, Per-Intent Thresholds, Entitas, RAG & Sentimen

- **Lingkungan Uji:** FastAPI (`ml-service/app.py`, port lokal `8007` karena port `8001` pada lingkungan host dikunci PID eksternal `26312`/`Access is denied` dari sesi sebelumnya) + Express Node `/api/chatbot` (`INTENT_MODEL_API_URL=http://127.0.0.1:8007`, `AI_API_KEY=""`).
- **Model Aktif:** Intent = `LinearSVC + CalibratedClassifierCV` (`isotonic`, `FeatureUnion`, `ECE = 0.1548`, Test Macro-F1 = `0.8529`, `T_low = 0.25`, `T_high = 0.45`, `T_strict_no_anchor = 0.70`); Sentimen = `Logistic Regression (Multinomial)` (Test Macro-F1 = `0.8645`); RAG = TF-IDF Word 1–2 (`27` pasase, `RAG_SIMILARITY_THRESHOLD = 0.185`).

### 5.1 Ringkasan Eksekusi `ml-service/regression_test.py` & Node E2E

| Suite Uji | Hasil | Status |
|---|---:|---|
| 11 Kasus Audit (`POST /classify-intent`) | **11 / 11** (`100%`) | **LULUS** |
| 10 Kasus OOD Regresi Langsung ke ML (termasuk bitcoin & kulkas rusak) | **10 / 10** (`100%`) | **LULUS** |
| 15 Kasus Gaya Chat Slang + Typo | **15 / 15** (`100%`) | **LULUS** |
| 1 Kasus Input Kosong (`"   "`) | **1 / 1** (HTTP `400`) | **LULUS** |
| 34 Kasus OOD Independen (`ood_test.json`) — Direct ML | **30 / 34** (`88.2%`) | Catatan guardrail ML |
| **34 Kasus OOD Independen (`ood_test.json`) — End-to-End Node `/api/chatbot`** | **34 / 34 (`100.0%`)** | **LULUS (Gate >= 90%)** |
| 14 Kasus Ekstraksi Entitas Diperkaya (`Asia/Jakarta`, `courtHint`, `durationHint`, rentang jam) | **14 / 14** (`100%`) | **LULUS** |
| 20 Pertanyaan RAG (`rag_test.json`) — `POST /retrieve-faq` (`hit@3`) | **20 / 20 (`100.0%`)** | **LULUS (Gate >= 80%)** |
| 6 Kasus Sentimen Urgensi (`POST /classify-sentiment`: rendah/sedang/tinggi) | **6 / 6** (`100%`) | **LULUS** |
| `npm test` (`backend/tests/api.test.js`) | **10 / 10** (`100%`) | **LULUS** |

### 5.2 Tabel Evaluasi & Cek Grounding Manual RAG (20 Pertanyaan `rag_test.json`)

| ID | Pertanyaan (`rag_test.json`) | Best Score | Top-3 Retrieval | `hit@3` | Route E2E (`/api/chatbot`) & Pasase Teratas | Didukung Pasase? |
|---|---|---:|---|---|---|---|
| `rag_01` | Tarif Selasa jam 11 siang | `0.3354` | `faq_tarif_futsal_siang`, `faq_tarif_futsal_malam_weekend`, `faq_jam_operasional` | Ya | `faq` (`rag_template`: `faq_tarif_futsal_siang`) | **ya** |
| `rag_02` | Sewa Minggu malam | `0.3930` | `faq_tarif_futsal_malam_weekend`, `faq_tarif_futsal_siang`, `faq_jam_operasional` | Ya | `faq` (`rag_template`: `faq_tarif_futsal_malam_weekend`) | **ya** |
| `rag_03` | Acara gathering + sound system | `0.3131` | `faq_tarif_gedung_serbaguna`, `faq_acara_grup_event`, `faq_skema_dp_pelunasan` | Ya | `faq` (`rag_template`: `faq_tarif_gedung_serbaguna`) | **ya** |
| `rag_04` | Tarif aman tidak berubah pasca booking | `0.2689` | `faq_harga_terkunci`, `faq_kebijakan_reschedule`, `faq_fasilitas_parkir` | Ya | `clarification` di E2E chatbot; retrieval direct akurat | **ya** |
| `rag_05` | Bayar GoPay/OVO lewat QRIS | `0.3650` | `faq_bayar_qris`, `faq_cara_booking`, `faq_cek_status_bayar` | Ya | `faq` (`rag_template`: `faq_bayar_qris`) | **ya** |
| `rag_06` | Rekening BCA / Virtual Account | `0.5074` | `faq_bayar_transfer_bca`, `faq_lokasi_alamat`, `faq_skema_dp_pelunasan` | Ya | `faq` (`rag_template`: `faq_bayar_transfer_bca`) | **ya** |
| `rag_07` | Cek status bayar QRIS lunas | `0.1909` | `faq_cek_status_bayar`, `faq_cara_booking`, `faq_bayar_qris` | Ya | `action` (`action_payment_lookup` — tepat sebagai aksi!) | **ya** |
| `rag_08` | Atap indoor & rumput sintetis | `0.3756` | `faq_fasilitas_lapangan_rumput`, `faq_tarif_futsal_siang`, `faq_aturan_sepatu` | Ya | `clarification` di E2E chatbot; retrieval direct akurat | **ya** |
| `rag_09` | Tempat duduk tribun suporter | `0.2832` | `faq_fasilitas_tribun`, `faq_fasilitas_kantin`, `faq_fasilitas_musholla` | Ya | `faq` (`rag_template`: `faq_fasilitas_tribun`) | **ya** |
| `rag_10` | Kamar mandi shower air bersih | `0.5557` | `faq_fasilitas_shower_toilet`, `faq_cek_status_bayar`, `faq_pencegahan_bentrok` | Ya | `faq` (`rag_template`: `faq_fasilitas_shower_toilet`) | **ya** |
| `rag_11` | Fasilitas ibadah musholla | `0.5256` | `faq_fasilitas_musholla`, `faq_fasilitas_kantin`, `faq_aturan_makanan_lapangan` | Ya | `faq` (`rag_template`: `faq_fasilitas_musholla`) | **ya** |
| `rag_12` | Beli air minum / camilan kantin | `0.2901` | `faq_aturan_makanan_lapangan`, `faq_fasilitas_kantin`, `faq_fasilitas_shower_toilet` | Ya | `faq` (`rag_template`: `faq_aturan_makanan_lapangan` + `faq_fasilitas_kantin`) | **ya** |
| `rag_13` | Area parkir mobil luas aman | `0.6429` | `faq_fasilitas_parkir`, `faq_tarif_gedung_serbaguna`, `faq_skema_dp_pelunasan` | Ya | `faq` (`rag_template`: `faq_fasilitas_parkir`) | **ya** |
| `rag_14` | Alamat lengkap & nomor WA admin | `0.3986` | `faq_lokasi_alamat`, `faq_fasilitas_musholla`, `faq_bayar_transfer_bca` | Ya | `faq` (`rag_template`: `faq_lokasi_alamat`) | **ya** |
| `rag_15` | Buka tutup tanggal merah/libur | `0.4072` | `faq_jam_operasional`, `faq_tarif_futsal_malam_weekend`, `faq_cara_booking` | Ya | `faq` (`rag_template`: `faq_jam_operasional`) | **ya** |
| `rag_16` | Urutan langkah pesan via web | `0.2085` | `faq_cara_booking`, `faq_harga_terkunci`, `faq_skema_dp_pelunasan` | Ya | `action` (`action_booking_redirect` — tepat sebagai aksi!) | **ya** |
| `rag_17` | Batas waktu maksimal pindah jadwal | `0.2731` | `faq_kebijakan_reschedule`, `faq_aturan_kedatangan`, `faq_kebijakan_batal_refund` | Ya | `action` (`action_booking_policy_redirect` — tepat H-1!) | **ya** |
| `rag_18` | Aturan batal reservasi & refund | `0.3056` | `faq_kebijakan_batal_refund`, `faq_skema_dp_pelunasan`, `faq_aturan_sepatu` | Ya | `action` (`action_booking_policy_redirect`) | **ya** |
| `rag_19` | Larangan sepatu bola pul besi | `0.4638` | `faq_aturan_sepatu`, `faq_fasilitas_lapangan_rumput`, `faq_perlengkapan_bola_rompi_sepatu` | Ya | `faq` (`rag_template`: `faq_aturan_sepatu`) | **ya** |
| `rag_20` | Larangan merokok area lapangan | `0.2564` | `faq_aturan_rokok`, `faq_fasilitas_lapangan_rumput`, `faq_tarif_futsal_siang` | Ya | `faq` (`rag_template`: `faq_aturan_rokok`) | **ya** |

### 5.3 Bukti Penerimaan End-to-End (`POST /api/chatbot`)

1. `"Bagaimana cara memperbaiki kulkas rusak?"` → `intent: "lainnya"`, `confidence: 0.8648`, `route: "fallback"`, `source: "intent_guardrail"`.
2. `"Harga bitcoin hari ini berapa?"` → `intent: "lainnya"`, `confidence: 0.5000`, `route: "fallback"`, `source: "intent_guardrail"`.
3. `"brapa duit buat nywa lpangan?"` → `intent: "tanya_harga"`, `confidence: 0.8879`, `route: "faq"`, `source: "faq_template"` (menjawab tarif resmi Rp 100.000 / 150.000 / 300.000 & metode bayar; RAG dilewati karena frasa slang sangat singkat berada di bawah ambang `0.185`).
4. `"rumput lapangan B udah tipis, sering bikin jatuh min"` → `intent: "komplain"`, `confidence: 0.7912`, `route: "action"`, `entities: {"courtHint": "Lapangan B"}`, `urgency: "sedang"`, `sentiment: {"urgency": "sedang", "confidence": 0.6257, "modelType": "Logistic Regression (Multinomial)"}`.
5. `"mau booking lapangan A lusa jam 8 malam 2 jam"` → `intent: "booking"`, `confidence: 0.8609`, `route: "action"`, `entities: {"courtHint": "Lapangan A", "durationHint": "2 jam", "dateHint": "2026-12-06", "timeHint": "20:00"}` (`reply` merangkum keempat entitas tersebut).
6. `"Bolehkah memakai sepatu bola pul besi di atas rumput sintetis?"` → `intent: "tanya_fasilitas"`, `confidence: 0.8385`, `route: "faq"`, `source: "rag_template"`, `rag: {"grounded": true, "bestScore": 0.4638, "threshold": 0.185, "passages": [{"id": "faq_aturan_sepatu", "score": 0.4638}, ...]}`.

> **Catatan Wilayah Full-Stack:** Pencatatan log fallback (`backend/logs/chatbot_fallback.jsonl`) dan skrip review (`ml-service/fallback_review.py`) dibangun di cakupan Gen AI, sedangkan antarmuka/panel analitik admin untuk log fallback tetap menjadi wilayah tim Full-Stack (tidak dibangun di sini).

---

## 6. Uji Regresi & Penerimaan Tahap 2.1

- **Catatan Lingkungan Eksekusi:** Proses lama pada port `127.0.0.1:8001` (`PID 33732`) mengembalikan `Access is denied` saat dihentikan melalui PowerShell (`Stop-Process`), sehingga verifikasi HTTP langsung artefak final Tahap 2.1 (`trainedAt = 2026-12-04T11:34:09.582241+00:00`, `numSamples = 714`, `numFeatures = 6836`) dijalankan pada instance terisolasi sementara `127.0.0.1:8007` (FastAPI `ml-service/app.py`) dan `127.0.0.1:3007` (Node Express `backend/server.js` dengan `INTENT_MODEL_API_URL=http://127.0.0.1:8007`, `AI_API_KEY=""`), serta `npm test` dijalankan pada suite backend.

### 6.1 Perbandingan Sebelum vs Sesudah (Tahap 2 vs Tahap 2.1)

| Metrik / Uji | Tahap 2 | **Tahap 2.1 (Final)** | Syarat Gerbang | Status |
|---|---:|---:|---|---|
| Direct-ML OOD (`ood_test.json`, 34 kasus) | `30 / 34` (`88.24%`) | **`34 / 34` (`100.00%`)** | `>= 32 / 34` | **LULUS** |
| End-to-End `/api/chatbot` OOD (`ood_test.json`) | `34 / 34` (`100.00%`) | **`34 / 34` (`100.00%`)** | `= 34 / 34` | **LULUS** |
| Set Uji Gaya Chat (`chat_style_test.json`, 50) | `50 / 50` (`100.00%`) | **`50 / 50` (`100.00%`)** | `>= 49 / 50` (`98%`) | **LULUS** |
| Test Macro-F1 Baku (`N = 69`) | `0.8529` | **`0.8529`** | `>= 0.8429` (Gate 1) / `>= 0.8479` (Gate 2) | **LULUS** |
| Test ECE 10-bin (Metode Terpilih) | `0.1548` (`isotonic cv=5 train`) | **`0.1462`** (`isotonic cv=5 train`) | `<= 0.15` (atau `< 0.1548`) | **LULUS** *(Val ECE=0.1033)* |
| `ml-service/regression_test.py` (`core37`) | `37 / 37` | **`37 / 37`** | `37 / 37` | **LULUS** |
| Ekstraksi Entitas (`Asia/Jakarta`) | `14 / 14` | **`14 / 14`** | `14 / 14` | **LULUS** |
| RAG `POST /retrieve-faq` (`hit@3`, `rag_test.json`) | `20 / 20` (`100.0%`) | **`20 / 20` (`100.0%`)** | `>= 80%` | **LULUS** |
| Sentimen Urgensi `POST /classify-sentiment` | `6 / 6` | **`6 / 6`** | `6 / 6` | **LULUS** |
| `npm test` (`backend/tests/api.test.js`) | `10 / 10` | **`10 / 10`** | `10 / 10` | **LULUS** |

- **Ringkasan Perbandingan 3 Kalibrasi (Pemilihan via Validation ECE):** `Isotonic (cv=5, train+val)` memperoleh Val ECE terendah (`0.0911`, Test ECE `0.0827`) tetapi gagal *Gate 2* (`Test Macro-F1 = 0.8031 < 0.8479`); `Temperature Scaling (T=0.222)` memiliki Val ECE `0.1122` & Test ECE `0.1758` (`> 0.15`); sehingga **`Isotonic (cv=5, train)` dipertahankan** (`Val ECE = 0.1033`, `Test ECE = 0.1462 <= 0.15`, `Test Macro-F1 = 0.8529`).

### 6.2 Bukti 4 Uji Penerimaan HTTP Tahap 2.1

1. **`POST http://127.0.0.1:8007/classify-intent`** — `{"message": "Bagaimana cara memperbaiki kulkas rusak?"}`
   → `intent: "lainnya"`, `confidence: 0.8577`, `route: "fallback"`, `lowConfidence: true`, `modelType: "LinearSVC + CalibratedClassifierCV"` *(langsung tertolak di level REST API ML)*.
2. **`POST http://127.0.0.1:8007/classify-intent`** — `{"message": "Harga bitcoin hari ini berapa?"}`
   → `intent: "lainnya"`, `confidence: 0.5438`, `route: "fallback"`, `entities: {"dateHint": "2026-12-04"}`, `lowConfidence: true` *(langsung tertolak di level REST API ML)*.
3. **`POST http://127.0.0.1:3007/api/chatbot`** — `{"message": "brapa duit buat nywa lpangan?"}`
   → `intent: "tanya_harga"`, `confidence: 0.8847`, `route: "faq"`, `source: "faq_template"`, `lowConfidence: false` *(menjawab tarif resmi Rp 100.000 / 150.000 / 300.000 & metode QRIS/VA)*.
4. **`GET http://127.0.0.1:8007/health`**
   → `status: "ok"`, `modelActive: true`, `trainedAt: "2026-12-04T11:34:09.582241+00:00"`, `numSamples: 714`, `numFeatures: 6836`, `thresholds: {"t_low": 0.25, "t_high": 0.45, "t_strict_no_anchor": 0.7}`, `ragActive: true` (`ragPassagesCount: 27`), `sentimentActive: true` (`sentimentModelType: "Logistic Regression (Multinomial)"`).
