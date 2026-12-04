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
| `route` | `"faq" \| "action" \| "clarification" \| "fallback"` | Keputusan routing berdasarkan intent & ambang `(T_low = 0.35, T_high = 0.45)`. |
| `entities` | `object` | Entitas opsional: `bookingCode` (`LFF-XXXX-XXX`), `phoneNumber`, `dateHint` (`YYYY-MM-DD`), `timeHint` (`HH:MM`). |
| `lowConfidence` | `boolean` | `true` bila `confidence < T_high` (`0.45`) atau tidak ada fitur vocabulary yang cocok. |
| `modelType` | `string` | Nama model aktif (`"LinearSVC + CalibratedClassifierCV"`). |

#### Aturan Nilai `route`
- **`fallback`**: `intent == "lainnya"`, `confidence < 0.35`, atau tidak ada fitur vocabulary yang cocok.
- **`clarification`**: `0.35 <= confidence < 0.45` (server chatbot menampilkan pilihan topik dari `candidates` top-3).
- **`faq`**: `confidence >= 0.45` dan `intent` termasuk `sapaan`, `tanya_harga`, `tanya_fasilitas`, `tanya_lokasi_jam`.
- **`action`**: `confidence >= 0.45` dan `intent` termasuk `cek_ketersediaan`, `booking`, `ubah_jadwal`, `batalkan_booking`, `status_pembayaran`, `komplain`.

Contoh response (Action + Entities):
```json
{
  "message": "Lapangan kosong jam 19.00 malam ini?",
  "intent": "cek_ketersediaan",
  "confidence": 0.6369,
  "candidates": [
    { "intent": "cek_ketersediaan", "confidence": 0.6369 },
    { "intent": "booking", "confidence": 0.2779 },
    { "intent": "tanya_lokasi_jam", "confidence": 0.0234 }
  ],
  "route": "action",
  "entities": {
    "dateHint": "2026-12-04",
    "timeHint": "19:00"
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
