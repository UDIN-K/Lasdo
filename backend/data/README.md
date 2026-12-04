# Dataset Klasifikasi Maksud Pesan (Intent) — Lasdo Family Futsal

**Pemilik:** Gen AI — Yovana Ibnu Sina (Tim A26-CS150, Capstone Asah 2026)
**File:** [`intents.json`](./intents.json) · **Versi:** 2.2.1 · **Bahasa:** Indonesia
**Set Uji Independen:** [`chat_style_test.json`](./chat_style_test.json) (50 kalimat) · [`ood_test.json`](./ood_test.json) (34 kalimat)

> [!IMPORTANT]
> **Ini data SINTETIS buatan tim.** Seluruh kalimat ditulis dan dikurasi manual oleh tim Gen AI A26-CS150.
> Dataset ini **bukan** log percakapan WhatsApp/chat pelanggan asli Lasdo Family Futsal, dan tidak
> boleh diklaim sebagai data lapangan. Flag `metadata.isSyntheticData = true` di `intents.json`.

## 1. Tujuan

Melatih model klasifikasi maksud pesan yang disajikan lewat REST API FastAPI (`ml-service/`).
API mengembalikan `intent` + `confidence`, lalu chatbot FAQ me-routing pesan ke:

| Route | Intent | Perilaku chatbot |
|---|---|---|
| `faq` | `sapaan`, `tanya_harga`, `tanya_fasilitas`, `tanya_lokasi_jam` | Jawab FAQ (generatif/template) dalam konteks usaha |
| `action` | `cek_ketersediaan`, `booking`, `ubah_jadwal`, `batalkan_booking`, `status_pembayaran`, `komplain` | Arahkan ke fitur/halaman terkait (jadwal, form pemesanan, cek status, kontak pengelola) |
| `fallback` | `lainnya` | Tolak sopan (guardrail di luar konteks) |

## 2. Ringkasan isi (v2.2.1)

| Intent | Dasar (`examples`) | Latih Tambahan (`hardNegativeOOD` / `chatBoundaryTrain`) | Augmentasi (`augmentedExamples`) | Total | Cakupan |
|---|---:|---:|---:|---:|---|
| `sapaan` | 39 (dedup) | 0 | 1 | 40 | Salam pembuka, permisi, tes chat |
| `tanya_harga` | 46 | 4 (`chatBoundaryTrain`) | 20 | 70 | Tarif sewa, metode bayar (QRIS/transfer/DP), *ongkos* |
| `tanya_fasilitas` | 46 | 0 | 17 | 63 | Fasilitas, pertanyaan kebersihan/kelayakan, aturan sewa |
| `tanya_lokasi_jam` | 39 | 0 | 8 | 47 | Alamat, patokan, rute, jam buka/tutup, hari operasional |
| `cek_ketersediaan` | 43 | 0 | 20 | 63 | Slot kosong/terisi & pertanyaan keramaian |
| `booking` | 42 | 4 (`chatBoundaryTrain`) | 20 | 66 | Ingin memesan / lock jadwal (ekstrak entitas + form web) |
| `ubah_jadwal` | 38 | 4 (`chatBoundaryTrain`) | 20 | 62 | Reschedule, pindah slot/jam/tanggal |
| `batalkan_booking` | 38 | 4 (`chatBoundaryTrain`) | 20 | 62 | Pembatalan, prosedur batal pesanan masuk, refund |
| `status_pembayaran` | 40 | 0 | 20 | 60 | Cek status pesanan/pembayaran (kode booking / WA) |
| `komplain` | 42 | 4 (`chatBoundaryTrain`) | 20 | 66 | Keluhan eksplisit & implisit (rumput tipis/rusak) |
| `lainnya` | 42 (dedup) | 53 (`hardNegativeOOD`) | 20 | 115 | Di luar konteks, noise/OOD, + *hard-negative* non-Lasdo |
| **Total** | **458 mentah (455 dedup)** | **73 (train-only)** | **186** | **714** | `hardNegativeOOD`, `chatBoundaryTrain`, & `augmentedExamples` hanya masuk split `train` |

## 3. Metode pembuatan

1. **Penurunan kategori** dari kebutuhan Project Plan (FAQ tarif/fasilitas/aturan/lokasi, cek jadwal,
   pemesanan, status QRIS, keluhan) dan alur fitur aplikasi yang sudah ada.
2. **Penulisan manual** oleh tim, meniru gaya chat pelanggan UMKM di Indonesia:
   - mayoritas **informal** (sapaan `kak/min/bang/gan`, singkatan `brp/bsk/nggak`, salah ketik ringan
     seperti `boking`, `resedul`, `malem`);
   - sebagian **semi-formal/baku** ("mohon info tarif sewa lapangan", "saya ingin membatalkan pemesanan");
   - kode booking (`LFF-XXXX-XXX`), nomor WA, jam (`19.00`, `jam 7 malam`), dan tanggal relatif
     (`besok`, `lusa`, `tanggal 20`) disisipkan agar model belajar dari pola ter-masking.
3. **Kurasi**: menghapus duplikat persis, menyeimbangkan jumlah per intent (34–40), dan memperbanyak
   kelas yang lemah di versi sebelumnya (`komplain` hanya 16 sampel pada v1).
4. **Augmentasi Sintetis (`augmentedExamples`, v2.1.0)**: Dari kalimat dasar, skrip generator menghasilkan variasi salah ketik (*typo*), penghilangan vokal (*vowel drop*), dan partikel chat secara programatis agar fitur subword `char_wb (3–5)` mempelajari ketahanan gaya ketik. Setiap item menyimpan `parentRaw` dan **hanya dimasukkan ke split `train` jika induknya berada di `train`**, sehingga 0 kebocoran ke `val`/`test`.
5. **Hard-Negative OOD & Batas Gaya Chat (v2.2.0–2.2.1)**: `hardNegativeOOD` (53 kalimat non-Lasdo — 45 dari v2.2.0 + 8 parafrase OOD tambahan di v2.2.1 untuk pola otomotif, elektronik rumah tangga, makanan, dan cuaca — yang meminjam kata domain seperti *harga, rusak, jadwal, bayar, lapangan, bersih, ramai*) serta `chatBoundaryTrain` (20 parafrase batas 5 pola kesalahan gaya chat) disuntikkan **hanya ke split `train`**.
6. **Pemisahan uji**: 11 kasus uji audit + 15 kasus regresi gaya chat + 10 kasus OOD regresi + 50 kasus `chat_style_test.json` + 34 kasus `ood_test.json` + 5 probe parafrase **tidak dimasukkan** ke dataset latih; `ml-service/train_intent.py` memverifikasinya otomatis (0% tumpang tindih mentah maupun pasca-preprocessing).

## 4. Aturan anotasi

| Aturan | Keputusan label |
|---|---|
| Tanya **cara/metode** bayar (QRIS, transfer, tunai, DP) tanpa merujuk pesanan tertentu | `tanya_harga` (FAQ) |
| Tanya **status** bayar/pesanan tertentu (lunas? sudah dikonfirmasi? sertakan kode/WA) | `status_pembayaran` (aksi) |
| Tanya **ramai/sepi/padat** pada hari/jam tertentu | `cek_ketersediaan` (aksi → halaman jadwal) |
| Tanya **jam buka/tutup** operasional (bukan slot) | `tanya_lokasi_jam` (FAQ) |
| Tanya **slot kosong** pada jam/tanggal tertentu | `cek_ketersediaan` |
| Ingin **memesan** / tanya alur pesan | `booking` |
| Tanya **aturan/tata tertib** (sepatu, rokok, makanan, kapasitas) | `tanya_fasilitas` (FAQ) |
| **Syarat batal/refund** | `batalkan_booking`; **syarat reschedule** → `ubah_jadwal` |
| Keluhan atas kejadian/kondisi (kotor, rusak, dibatalkan sepihak, tagihan salah) | `komplain` |
| Salam tanpa pertanyaan spesifik | `sapaan`; salam + pertanyaan → label pertanyaannya |
| Topik di luar usaha, string acak, angka/tanda baca saja | `lainnya` |

Setiap kalimat diberi **satu** label (single-label). Kalimat ambigu yang tidak dapat diputuskan
dengan aturan di atas tidak dimasukkan.

## 5. Keterbatasan

- Data sintetis belum tentu mewakili distribusi kata dan typo pelanggan nyata; performa di lapangan
  bisa lebih rendah daripada metrik evaluasi offline.
- Ukuran kecil (±455 kalimat dasar + augmentasi train-only) → metrik per kelas pada test set (±6 sampel/kelas) memiliki varians tinggi.
- Rencana perbaikan: pesan fallback termasking yang tercatat di `backend/logs/chatbot_fallback.jsonl` ditinjau mingguan lewat `ml-service/fallback_review.py` untuk memperkaya dataset berizin dan terkurasi.

## 6. Dataset Tambahan — RAG FAQ & Sentimen Urgensi Keluhan (Side Quests)

1. **Basis Pengetahuan FAQ ([`faq_knowledge.json`](./faq_knowledge.json)) + Evaluasi ([`rag_test.json`](./rag_test.json)):**
   - Berisi **27 pasase pengetahuan** yang diturunkan langsung dari fakta & template resmi repo (`constants.js`, `aiService.js`, Project Plan). Pasase yang belum ditetapkan di master sistem diberi flag `"perlu_konfirmasi_umkm": true` dan tidak dikarang angkanya.
   - `rag_test.json` berisi **20 pertanyaan gaya FAQ independen** (0% tumpang tindih dengan `intents.json`) untuk menguji `hit@3` dan grounding.
2. **Dataset Sentimen Urgensi Keluhan ([`sentiment_urgency.json`](./sentiment_urgency.json)):**
   - **Data SINTETIS buatan tim (`isSyntheticData = true`)** sebanyak **240 kalimat ter-deduplikasi** seimbang dalam 3 kelas (`rendah = 80`, `sedang = 80`, `tinggi = 80`), bukan log komplain asli pelanggan.
   - **Kriteria pelabelan sintetik:** `tinggi` (marah, mengancam batal/refund/lapor, bentrok aktif, cedera/bahaya/double charge), `sedang` (keluhan jelas fasilitas/servis bernada wajar), `rendah` (saran/masukan ringan atau pertanyaan sopan).
