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
