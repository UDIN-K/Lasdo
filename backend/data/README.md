# Dataset Klasifikasi Maksud Pesan (Intent) — Lasdo Family Futsal

**Pemilik:** Gen AI — Yovana Ibnu Sina (Tim A26-CS150, Capstone Asah 2026)
**File:** [`intents.json`](./intents.json) · **Versi:** 2.1.0 · **Bahasa:** Indonesia
**File Uji Gaya Chat Independen:** [`chat_style_test.json`](./chat_style_test.json) (50 kalimat)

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

## 2. Ringkasan isi (v2.1.0)

| Intent | Sampel Dasar (`examples`) | Augmentasi Sintetis (`augmentedExamples`) | Total Tersedia | Cakupan |
|---|---:|---:|---:|---|
| `sapaan` | 39 (dedup) | 1 | 40 | Salam pembuka, permisi, tes chat |
| `tanya_harga` | 46 | 20 | 66 | Tarif sewa **dan metode/cara pembayaran** (QRIS, transfer, e-wallet, tunai, DP) |
| `tanya_fasilitas` | 46 | 20 | 66 | Fasilitas pendukung, pertanyaan kondisi kebersihan/kelayakan, **dan aturan sewa** |
| `tanya_lokasi_jam` | 39 | 20 | 59 | Alamat, patokan, rute, jam buka/tutup, hari operasional |
| `cek_ketersediaan` | 43 | 20 | 63 | Slot kosong/terisi **dan pertanyaan keramaian** (ramai/sepi → halaman jadwal) |
| `booking` | 42 | 20 | 62 | Ingin memesan / cara pesan (ekstrak entitas + arahkan ke form web) |
| `ubah_jadwal` | 38 | 20 | 58 | Reschedule, pindah jam/tanggal, ubah durasi |
| `batalkan_booking` | 38 | 20 | 58 | Pembatalan, syarat batal, refund |
| `status_pembayaran` | 40 | 20 | 60 | Cek status pesanan/pembayaran tertentu (kode booking / nomor WA) |
| `komplain` | 42 | 20 | 62 | Pernyataan keluhan kebersihan, kerusakan, tagihan, staf |
| `lainnya` | 42 | 4 | 46 | Di luar konteks + noise/OOD (string acak pendek, angka, tanda baca) |
| **Total** | **458 mentah (455 dedup)** | **185** | **640** | 11 intent; augmentasi (maks. 20/intent) hanya masuk ke split `train` |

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
5. **Pemisahan uji**: 11 kasus uji audit + 15 kasus regresi gaya chat + 50 kasus uji gaya chat independen (`chat_style_test.json`) **tidak dimasukkan** ke dataset latih; `ml-service/train_intent.py` memverifikasinya otomatis (gagal bila ada kecocokan persis, sebelum maupun sesudah preprocessing). Split train/val/test dilakukan pada sampel dasar setelah deduplikasi berbasis teks hasil preprocessing.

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
- Ukuran kecil (±400 kalimat) → metrik per kelas pada test set (±6 sampel/kelas) memiliki varians tinggi.
- Rencana perbaikan: setelah aplikasi online, pesan ber-confidence rendah dapat dikumpulkan (dengan
  persetujuan dan anonimisasi) untuk anotasi ulang dan pelatihan berikutnya.
