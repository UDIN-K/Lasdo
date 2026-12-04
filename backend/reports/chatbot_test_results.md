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
