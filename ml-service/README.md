# Lasdo Intent Classification Service (`ml-service`)

Layanan REST API **FastAPI** khusus klasifikasi maksud pesan pelanggan (`intent` + `confidence`) untuk chatbot FAQ **Lasdo Family Futsal** (Deliverable Gen AI — Yovana Ibnu Sina, Tim A26-CS150).

---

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

- **Swagger UI:** `http://localhost:8001/docs`
- **Kontrak API Lengkap:** Lihat [`API_CONTRACT.md`](./API_CONTRACT.md)

### Menjalankan via Docker Lokal

```bash
cd ml-service
docker build -t lasdo-intent-api .
docker run -p 8001:8001 -e PORT=8001 lasdo-intent-api
```

---

## 2. Kontrak Ringkas API

- **`GET /health`**: Status layanan, model aktif, daftar label, dan ambang routing (`t_low: 0.35`, `t_high: 0.45`).
- **`POST /classify-intent`**:
  - Request: `{"message": "Lapangan kosong jam 19.00 malam ini?"}` (`text` diterima sebagai alias opsional; input kosong/invalid mengembalikan HTTP `400`).
  - Response: `message`, `intent`, `confidence`, `candidates` (top-3), `route` (`faq` | `action` | `clarification` | `fallback`), `entities` (`bookingCode`, `phoneNumber`, `dateHint`, `timeHint`), `lowConfidence`, `modelType`.

---

## 3. Opsi Persiapan Deployment Free-Tier (Belum Dideploy)

`Dockerfile` di folder ini sudah mendukung variabel `PORT` dinamis (`${PORT:-8001}`), sehingga dapat langsung dipakai pada layanan free-tier berikut:

1. **Render (Web Service — Docker / Python)**:
   - Root Directory: `ml-service`
   - Environment: `Docker` (atau Python dengan Start Command: `uvicorn app:app --host 0.0.0.0 --port $PORT`)
   - Health Check Path: `/health`
2. **Railway (Service dari subfolder `ml-service`)**:
   - Root Directory: `ml-service` (otomatis mendeteksi `Dockerfile`)
   - Generate domain publik Railway, lalu gunakan sebagai `INTENT_MODEL_API_URL`.
3. **Hugging Face Spaces (Docker SDK)**:
   - Buat Space bertipe **Docker**, salin isi `ml-service/`, dan atur `app_port: 7860` pada README Space (atau biarkan `PORT=7860` di environment Space).

---

## 4. Environment Variables yang Dibutuhkan

### Pada Layanan `ml-service` (FastAPI)
| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `8001` | Port HTTP Uvicorn (diisi otomatis oleh Render/Railway, atau `7860` di HF Spaces). |

### Pada Backend Utama Node.js (`backend/` / root `.env`)
| Variabel | Contoh Nilai | Wajib | Keterangan |
|---|---|---|---|
| `INTENT_MODEL_API_URL` | `https://lasdo-intent-api.onrender.com` (atau `http://127.0.0.1:8001` lokal) | Ya (untuk mode ML aktif) | URL dasar layanan FastAPI. Node otomatis memanggil `${INTENT_MODEL_API_URL}/classify-intent` dengan timeout 5 detik; bila kosong/error, Node beralih ke fallback template aman. |
| `AI_API_KEY` | *(kunci Gemini API)* | Opsional | Jika diisi, rute `faq` memakai Gemini API (prompt terstruktur + few-shot) dan fallback ke template FAQ bila kuota habis/error. |
| `AI_MODEL_NAME` | `gemini-1.5-flash` | Opsional | Nama model Gemini untuk jawaban generatif FAQ. |
