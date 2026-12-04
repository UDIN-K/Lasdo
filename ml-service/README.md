# Lasdo Intent Classification Service (`ml-service`)

Layanan REST API **FastAPI** khusus klasifikasi maksud pesan pelanggan (`intent` + `confidence`) untuk chatbot FAQ **Lasdo Family Futsal** (Deliverable Gen AI — Yovana Ibnu Sina, Tim A26-CS150).

## 1. Menjalankan Secara Lokal

```bash
cd ml-service
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt

# (Opsional) Latih ulang model & perbarui laporan evaluasi
python train_intent.py

# Jalankan REST API
uvicorn app:app --host 0.0.0.0 --port 8001
```

Dokumentasi interaktif Swagger tersedia di `http://localhost:8001/docs`.

## 2. Kontrak API

### `GET /health`
Memeriksa status layanan, model aktif, daftar label, dan ambang routing (`t_low`, `t_high`).

### `POST /classify-intent`
**Request body (JSON)**:
```json
{
  "message": "Lapangan kosong jam 19.00 malam ini?"
}
```
*(Field `text` juga diterima sebagai alias opsional; input kosong/non-valid mengembalikan HTTP `400`.)*

**Response `200 OK`**:
```json
{
  "message": "Lapangan kosong jam 19.00 malam ini?",
  "intent": "cek_ketersediaan",
  "confidence": 0.9123,
  "candidates": [
    { "intent": "cek_ketersediaan", "confidence": 0.9123 },
    { "intent": "booking", "confidence": 0.0312 },
    { "intent": "tanya_lokasi_jam", "confidence": 0.0154 }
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

### Aturan Routing (`route`)
- `fallback`: `intent == "lainnya"`, `confidence < t_low`, atau tidak ada fitur vocabulary yang cocok (noise/OOD total).
- `clarification`: `t_low <= confidence < t_high` (tampilkan pilihan topik top-3).
- `faq`: `confidence >= t_high` untuk `sapaan`, `tanya_harga`, `tanya_fasilitas`, `tanya_lokasi_jam`.
- `action`: `confidence >= t_high` untuk `cek_ketersediaan`, `booking`, `ubah_jadwal`, `batalkan_booking`, `status_pembayaran`, `komplain`.
