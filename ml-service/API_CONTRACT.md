# Kontrak REST API — Lasdo Intent Classification Service

**Layanan:** `ml-service` (FastAPI) · **Versi:** `1.0.0` · **Pemilik Deliverable:** Gen AI — Yovana Ibnu Sina (Tim A26-CS150)

Dokumen ini menjadi kontrak resmi antara layanan **FastAPI (`ml-service`)** dan server aplikasi **Node.js/Express (`backend`)** yang dikelola tim Full-Stack.

---

## 1. Base URL & Dokumentasi Interaktif

- **Lokal (default):** `http://127.0.0.1:8001` (dikonfigurasi di Node lewat environment variable `INTENT_MODEL_API_URL`)
- **Swagger UI:** `GET /docs`
- **OpenAPI JSON:** `GET /openapi.json`

---

## 2. Endpoint

### 2.1 `GET /health`

Memeriksa kesiapan layanan, model aktif, daftar label intent, dan ambang batas routing (`t_low`, `t_high`).

**Response `200 OK`**:
```json
{
  "status": "ok",
  "service": "lasdo-intent-api",
  "modelActive": true,
  "modelType": "LinearSVC + CalibratedClassifierCV",
  "trainedAt": "2026-12-04T05:56:11.544842+00:00",
  "numSamples": 395,
  "numFeatures": 1551,
  "labels": [
    "batalkan_booking",
    "booking",
    "cek_ketersediaan",
    "komplain",
    "lainnya",
    "sapaan",
    "status_pembayaran",
    "tanya_fasilitas",
    "tanya_harga",
    "tanya_lokasi_jam",
    "ubah_jadwal"
  ],
  "thresholds": {
    "t_low": 0.35,
    "t_high": 0.45
  }
}
```

---

### 2.2 `POST /classify-intent`

Mengklasifikasikan maksud pesan pelanggan, mengembalikan skor keyakinan (`confidence`), top-3 kandidat, keputusan routing (`route`), serta ekstraksi entitas berbasis regex.

#### Request

- **Header:** `Content-Type: application/json`
- **Body:**

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `message` | `string` | Ya* | Teks pesan pelanggan (wajib non-kosong, maksimal 500 karakter setelah `trim()`). |
| `text` | `string` | Opsional | Alias kompatibilitas bila `message` tidak dikirim (`message` diprioritaskan). |

*\*Salah satu dari `message` atau `text` harus berupa string non-kosong.*

Contoh request:
```json
{
  "message": "Lapangan kosong jam 19.00 malam ini?"
}
```

#### Response `200 OK`

| Field | Tipe | Keterangan |
|---|---|---|
| `message` | `string` | Pesan yang sudah di-`trim()`. |
| `intent` | `string` | Label intent teratas (atau `"lainnya"` bila OOD total tanpa fitur vocabulary). |
| `confidence` | `number` | Probabilitas terkalibrasi `[0.0, 1.0]` (4 desimal). |
| `candidates` | `array<{intent: string, confidence: number}>` | Top-3 kandidat intent beserta probabilitasnya. |
| `route` | `"faq" \| "action" \| "clarification" \| "fallback"` | Keputusan routing berdasarkan intent, ambang global/per-intent, serta bukti jangkar domain Lasdo. |
| `entities` | `object` | Entitas opsional (perubahan aditif untuk Full-Stack): `bookingCode` (`LFF-XXXX-XXX`), `phoneNumber`, `dateHint` (`YYYY-MM-DD` zona `Asia/Jakarta` dari tanggal ISO/relatif seperti `besok`, `lusa`, `minggu depan`, `akhir pekan ini`), `timeHint` (`HH:MM` atau rentang `HH:MM-HH:MM`), `courtHint` (`Lapangan A/B/C` atau `Gedung Serbaguna`), `durationHint` (`2 jam`, `1 jam`, `90 menit`). |
| `lowConfidence` | `boolean` | `true` bila di bawah `t_high` kelas/global atau diturunkan oleh guardrail domain-anchor / no-known-feature. |
| `modelType` | `string` | Nama model aktif (`"LinearSVC + CalibratedClassifierCV"`). |

#### Aturan Nilai `route`
- **`fallback`**: `intent == "lainnya"`, `confidence < t_low`, tidak ada fitur vocabulary `word`, atau tanpa bukti domain pada confidence rendah.
- **`clarification`**: `t_low <= confidence < t_high` (atau tanpa jangkar domain pada pita menengah) — server chatbot menampilkan pilihan topik dari `candidates` top-3.
- **`faq`**: `confidence >= t_high` dan `intent` termasuk `sapaan`, `tanya_harga`, `tanya_fasilitas`, `tanya_lokasi_jam`.
- **`action`**: `confidence >= t_high` dan `intent` termasuk `cek_ketersediaan`, `booking`, `ubah_jadwal`, `batalkan_booking`, `status_pembayaran`, `komplain`.

Contoh response (Action + Entities diperkaya — aditif untuk Full-Stack):
```json
{
  "message": "mau booking lapangan A lusa jam 8 malam 2 jam",
  "intent": "booking",
  "confidence": 0.8912,
  "candidates": [
    { "intent": "booking", "confidence": 0.8912 },
    { "intent": "cek_ketersediaan", "confidence": 0.0541 },
    { "intent": "ubah_jadwal", "confidence": 0.0184 }
  ],
  "route": "action",
  "entities": {
    "courtHint": "Lapangan A",
    "dateHint": "2026-12-06",
    "timeHint": "20:00",
    "durationHint": "2 jam"
  },
  "lowConfidence": false,
  "modelType": "LinearSVC + CalibratedClassifierCV"
}
```

Contoh response (Fallback guardrail):
```json
{
  "message": "Cuaca hari ini bagaimana?",
  "intent": "lainnya",
  "confidence": 0.337,
  "candidates": [
    { "intent": "lainnya", "confidence": 0.337 },
    { "intent": "cek_ketersediaan", "confidence": 0.3361 },
    { "intent": "tanya_lokasi_jam", "confidence": 0.0725 }
  ],
  "route": "fallback",
  "entities": {
    "dateHint": "2026-12-04"
  },
  "lowConfidence": true,
  "modelType": "LinearSVC + CalibratedClassifierCV"
}
```

---

### 2.3 `POST /retrieve-faq` *(Side Quest 1 — Aditif)*

Mengambil top-3 pasase pengetahuan resmi dari `backend/data/faq_knowledge.json` (27 pasase) menggunakan TF-IDF (word 1–2) + preprocessing Sastrawi (`ml-service/preprocess.py`) untuk keperluan *grounding* FAQ chatbot.

#### Request
```json
{
  "message": "Apakah boleh pakai sepatu bola pul besi di lapangan?"
}
```

#### Response `200 OK`
```json
{
  "query": "Apakah boleh pakai sepatu bola pul besi di lapangan?",
  "topPassages": [
    {
      "id": "faq_aturan_sepatu",
      "title": "Aturan Wajib Sepatu Futsal (Larangan Pul Besi)",
      "category": "tanya_fasilitas",
      "content": "Demi menjaga keawetan rumput sintetis indoor Lasdo Family Futsal...",
      "score": 0.4638,
      "perlu_konfirmasi_umkm": false
    }
  ],
  "bestScore": 0.4638,
  "threshold": 0.185,
  "grounded": true
}
```

- Jika `grounded === false` (`bestScore < 0.185`), chatbot Node otomatis kembali ke template FAQ standar `buildFaqTemplateReply`.

---

### 2.4 `POST /classify-sentiment` *(Side Quest 2 — Aditif untuk Full-Stack)*

Mengklasifikasikan tingkat urgensi keluhan pelanggan (`rendah` | `sedang` | `tinggi`) menggunakan model TF-IDF + Logistic Regression (`ml-service/train_sentiment.py`). Endpoint aktif otomatis hanya bila gate `testMacroF1 >= 0.70` terpenuhi dan `ENABLE_SENTIMENT_ENDPOINT != "false"` (jika nonaktif mengembalikan HTTP `503`).

#### Request
```json
{
  "message": "rumput lapangan B udah tipis, sering bikin jatuh min"
}
```

#### Response `200 OK`
```json
{
  "message": "rumput lapangan B udah tipis, sering bikin jatuh min",
  "urgency": "sedang",
  "confidence": 0.6842,
  "candidates": [
    { "urgency": "sedang", "confidence": 0.6842 },
    { "urgency": "tinggi", "confidence": 0.2141 },
    { "urgency": "rendah", "confidence": 0.1017 }
  ],
  "modelType": "Logistic Regression (Multinomial)"
}
```

- Saat chatbot/admin mendeteksi `intent === "komplain"`, Node memanggil endpoint ini (timeout 3 detik) dan menyertakan `urgency` + `sentiment` di metadata respons (serta menaikkan `suggestedAction` ke `"Hubungi Admin Segera (Prioritas Tinggi)"` bila `urgency === "tinggi"`).

---

## 3. Penanganan Error & Ketersediaan Layanan

### Error Validasi Input (`400 Bad Request`)

- **Input kosong / whitespace / tanpa `message` maupun `text`**:
```json
{
  "success": false,
  "message": "Parameter \"message\" tidak boleh kosong."
}
```
- **Panjang pesan melebihi 500 karakter**:
```json
{
  "success": false,
  "message": "Panjang pesan maksimal 500 karakter."
}
```
- **JSON tidak valid atau tipe field salah** (dari `RequestValidationError` handler):
```json
{
  "success": false,
  "message": "Format request tidak valid. Kirim JSON dengan field \"message\" berupa string."
}
```

### Error Tak Terduga (`500 Internal Server Error`)
```json
{
  "success": false,
  "message": "Terjadi kesalahan internal pada layanan klasifikasi."
}
```

### Perilaku Saat Layanan Tidak Tersedia (Sisi Backend Node)

- Backend Node memanggil `POST ${INTENT_MODEL_API_URL}/classify-intent` dengan **timeout 5000 ms (5 detik)**.
- Apabila `INTENT_MODEL_API_URL` kosong, terjadi timeout, kegagalan jaringan, atau status HTTP selain `2xx`:
  - Node **mencatat log peringatan** (`console.warn`) dengan detail galat.
  - Chatbot & endpoint admin **tidak mengembalikan HTTP 500 ke pengguna**; Node otomatis memakai **fallback template aman** (`getFallbackChatbotReply` / rule-based fallback di `aiService.js`) dengan penanda `source: "local_fallback"`.
