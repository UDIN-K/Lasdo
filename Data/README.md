# Dokumentasi Dataset & Analisis Data — Lasdo Family Futsal

**Capstone Project Program Asah 2026 (Dicoding & GoTo) — Tim A26-CS150**  
**Penanggung Jawab Data Science:** Muhamad Agung Somomiharjo (`ds128b6y1057`)

---

## 1. Latar Belakang & Transparansi Sumber Data

Proyek ini bertujuan mendigitalisasi operasional penyewaan lapangan futsal indoor dan gedung serbaguna pada UMKM **Lasdo Family Futsal**, sekaligus menyediakan analisis pola penyewaan serta fitur prediksi kepadatan per jam.

- **Status Data Asli UMKM:** Hingga tahap penyusunan dataset versi awal (Minggu 2), catatan pemesanan historis manual dari pihak UMKM belum tersedia secara lengkap.
- **Strategi Pengganti (Sesuai Project Plan):** Tim Data Science menyusun dataset simulasi terstruktur yang mengadaptasi pola kalender dari dataset publik **Bike Sharing (`day.csv`)** menjadi rentang tahun **2024–2025** untuk **18 slot jam operasional (`06:00–24:00 WIB`)**, diperkaya dengan label akhir pekan (`is_weekend`), hari libur nasional Indonesia (`is_libur_nasional`), serta simulasi penyewaan acara gedung serbaguna (`acara`).
- **Transparansi:** Seluruh baris ditandai kolom `sumber_data = dummy_simulasi` (dan di aplikasi web ditandai `isDemoData: true`) agar tidak diklaim sebagai catatan transaksi nyata UMKM.

---

## 2. Struktur Folder Data

```
Data/
├── README.md                    # Dokumentasi ini
├── requirements.txt             # Dependensi Python (pandas, streamlit, altair, dll)
├── notebooks/
│   └── adjusment_table_analysis.ipynb   # Notebook utama: EDA, visualisasi, modeling, handoff
├── dashboard/
│   └── dashboard.py             # Dashboard Streamlit untuk monitoring booking
├── docs/
│   ├── DATA_HANDOFF.md          # Handoff untuk tim Full-stack & Gen AI
│   └── (dokumentasi pendukung)
└── dataset/
    ├── reference/               # Dataset referensi asli (Bike Sharing Dataset)
    │   ├── day.csv              # Data harian (731 baris, 2011–2012)
    │   ├── hour.csv             # Data per jam (17.379 baris, 2011–2012)
    │   └── Readme.txt           # Dokumentasi dataset asli
    ├── processed/               # Data hasil olahan notebook (untuk EDA & modeling)
    │   ├── data_booking_per_jam.csv      # 13.158 baris, 2024–2025, 18 slot/jam
    │   └── tanggal_acara.csv             # 57 tanggal event/acara (seed 42)
    ├── generated/               # Data sintetis untuk skenario inferensi/evaluasi
    │   ├── data_booking_per_jam_asumsi_2026.csv   # 6.570 baris, 2026
    │   └── generate_asumsi_booking.py             # Generator skenario 2026
    └── docs/
        └── adjusment_tbl_day.txt         # Catatan penyesuaian kolom day.csv
```

---

## 3. Proses Pengolahan Data (*Data Wrangling*)

Seluruh langkah pengolahan terdokumentasi di `notebooks/adjusment_table_analysis.ipynb` dan catatan penyesuaian `dataset/docs/adjusment_tbl_day.txt`:

### A. Gathering Data
1. Memuat dataset sumber `dataset/reference/day.csv` (731 baris harian).
2. Membuat tabel slot jam operasional `06:00–24:00 WIB` (`slot_jam` `6` s/d `23`, total 18 slot per hari).

### B. Assessing Data
- Pengecekan missing values dan duplikasi pada `day.csv`: **0 missing values**, **0 duplikasi**.
- Ditemukan ketidaksesuaian tipe data pada kolom `dteday` (`object/string` diubah menjadi `datetime`) dan kebutuhan penyesuaian domain dari penyewaan sepeda 2011–2012 menjadi penyewaan lapangan/gedung di Indonesia tahun 2024–2025.

### C. Cleaning & Feature Engineering
1. Menghapus kolom yang tidak relevan dengan domain penyewaan arena (`temp`, `atemp`, `hum`, `windspeed`, `casual`, `registered`, `weathersit`).
2. Mengonversi tanggal ke periode `2024-01-01` s/d `2025-12-31` (731 hari unik, termasuk tahun kabisat 2024).
3. Menyesuaikan musim menjadi dua musim Indonesia: `Musim Kemarau` dan `Musim Hujan`.
4. Melakukan *cross join* tabel harian dengan 18 slot jam (`06:00–24:00`), menghasilkan **`13.158` baris** di `dataset/processed/data_booking_per_jam.csv` (0 sel kosong).
5. Menambahkan kolom `is_weekend`, `is_libur_nasional`, `jenis_penggunaan` (`futsal` dan blok hari `acara`), serta `status_terisi` yang sensitif terhadap kategori waktu (pagi-siang hari kerja, sore-malam hari kerja, akhir pekan, dan hari libur nasional).

---

## 4. Kamus Data (*Data Dictionary*) — `dataset/processed/data_booking_per_jam.csv`

Total baris: **13.158** | Total kolom: **12** | Missing values: **0** | Rentang tanggal: **`2024-01-01` s/d `2025-12-31`**

| No | Nama Kolom | Tipe Data | Contoh Nilai | Rentang / Kategori Valid | Deskripsi |
|---:|---|---|---|---|---|
| 1 | `tanggal` | `date` (`YYYY-MM-DD`) | `2024-01-01` | `2024-01-01` – `2025-12-31` (731 hari) | Tanggal slot penyewaan. |
| 2 | `hari` | `string` | `Senin` | `Senin`, `Selasa`, `Rabu`, `Kamis`, `Jumat`, `Sabtu`, `Minggu` | Nama hari dalam bahasa Indonesia sesuai `tanggal`. |
| 3 | `musim` | `string` | `Musim Kemarau` | `Musim Kemarau`, `Musim Hujan` | Klasifikasi musim di Indonesia berdasarkan bulan. |
| 4 | `jam_mulai` | `string` (`HH:MM`) | `06:00` | `06:00` – `23:00` | Jam mulai slot sewa berdurasi 1 jam. |
| 5 | `jam_selesai` | `string` (`HH:MM`) | `07:00` | `07:00` – `24:00` | Jam selesai slot sewa berdurasi 1 jam. |
| 6 | `slot_jam` | `integer` | `6` | `6` – `23` (18 slot/hari) | Representasi angka jam mulai (`jam_mulai`) untuk pemodelan numerik. |
| 7 | `is_weekend` | `integer` (binary) | `0` | `0` (Senin–Jumat), `1` (Sabtu–Minggu) | Penanda akhir pekan. |
| 8 | `is_libur_nasional` | `integer` (binary) | `1` | `0` (Bukan libur), `1` (Hari libur nasional) | Penanda hari libur nasional Indonesia. |
| 9 | `jenis_penggunaan` | `string` | `futsal` | `futsal` (91,66%), `acara` (8,34%) | Jenis penggunaan arena pada slot tersebut (`acara` = penyewaan gedung serbaguna berdurasi 1–5 hari penuh). |
| 10 | `jumlah_booking` | `integer` | `1` | `0`, `1` | Jumlah booking pada slot 1 jam tersebut (karena hanya 1 arena fisik). |
| 11 | `status_terisi` | `integer` (binary) | `1` | `0` (Kosong), `1` (Terisi) | **Variabel target** keterisian slot (`1` = terisi, `0` = tersedia). |
| 12 | `sumber_data` | `string` | `dummy_simulasi` | `dummy_simulasi` | Penanda asal data untuk transparansi bahwa dataset bersifat simulasi. |

---

## 5. Ringkasan Temuan Dataset Terbaru

Berdasarkan evaluasi langsung pada `dataset/processed/data_booking_per_jam.csv`:

- **Okupansi keseluruhan:** `5.367` dari `13.158` slot terisi (**40,79%**).
- **Perbandingan jenis hari:**
  - Hari kerja non-libur: **33,05%** (`8.928` slot)
  - Hari libur nasional: **46,60%** (`648` slot)
  - Akhir pekan (Sabtu–Minggu): **58,47%** (`3.744` slot)
- **Pola jam operasional (`06:00–24:00`):**
  - Jam puncak (*peak hours*): **17:00–22:00 WIB** dengan tingkat keterisian **51,4% – 54,2%** (tertinggi pada pukul `17:00` sebesar 54,2%).
  - Jam sepi (*off-peak*): pagi–siang `06:00–15:00` berkisar **32,8% – 38,9%** dan larut malam `22:00–24:00` sekitar **34,5% – 35,3%**.
- **Proporsi layanan:** `futsal` sebesar **91,66%** (`12.060` slot) dan `acara` (gedung serbaguna) sebesar **8,34%** (`1.098` slot).

---

## 6. Panduan Penggunaan untuk Tim Lain

### Untuk Tim Gen AI (Anas & Yovan)
1. **Target Prediksi:** Gunakan `status_terisi` (`0` / `1`) sebagai target klasifikasi biner.
2. **Fitur yang Direkomendasikan:** `slot_jam`, `hari` (encoded / cyclical), `is_weekend`, `is_libur_nasional`, `musim`, dan komponen tanggal (bulan/kuartal).
3. **Pencegahan *Data Leakage* (PENTING):** **Jangan** memasukkan kolom `jumlah_booking` (atau `jenis_penggunaan = acara` jika diketahui hanya setelah booking terjadi) sebagai fitur input saat memprediksi `status_terisi`, karena pada dataset ini `jumlah_booking` bernilai identik 1:1 dengan `status_terisi`.
4. **Rentang Jam Valid:** Model harus menerima `slot_jam` dari `6` hingga `23` (jam `06:00–24:00 WIB`) dan menolak jam di luar rentang tersebut dengan HTTP `400`.

### Untuk Tim Full-Stack (Fidel, Juan, Syafri)
1. **Jam Operasional Sistem:** Gunakan rentang `06:00 – 24:00 WIB` (18 slot per hari, `MIN_SLOT = 6`, `MAX_SLOT = 23`).
2. **Label Transparansi:** Setiap grafik atau KPI yang bersumber dari analisis/simulasi data ini wajib menampilkan penanda `isDemoData: true` di API dan keterangan simulasi di UI Pengelola.

---

## 7. Menjalankan Notebook Analisis

```bash
cd Data
pip install -r requirements.txt
jupyter notebook notebooks/adjusment_table_analysis.ipynb
```

## 8. Menjalankan Dashboard

```bash
cd Data
streamlit run dashboard/dashboard.py
```

## 9. Generate Data Asumsi 2026

```bash
cd Data/dataset/generated
python generate_asumsi_booking.py
# Output: data_booking_per_jam_asumsi_2026.csv
```

---

## 10. File Handoff & Referensi

| File | Lokasi Baru | Deskripsi |
|------|-------------|-----------|
| `DATA_HANDOFF.md` | `docs/DATA_HANDOFF.md` | Kontrak data, skema, API format, checklist validasi untuk tim Full-stack & Gen AI |
| `adjusment_tbl_day.txt` | `dataset/docs/adjusment_tbl_day.txt` | Catatan detail penyesuaian kolom `day.csv` → `data_booking_per_jam.csv` |
| `day.csv`, `hour.csv`, `Readme.txt` | `dataset/reference/` | Dataset Bike Sharing asli (sumber referensi) |
| `data_booking_per_jam.csv` | `dataset/processed/` | Data utama untuk EDA, visualisasi, modeling |
| `tanggal_acara.csv` | `dataset/processed/` | Daftar tanggal event/acara dari simulasi |
| `data_booking_per_jam_asumsi_2026.csv` | `dataset/generated/` | Data sintetis 2026 untuk inferensi/evaluasi |
| `generate_asumsi_booking.py` | `dataset/generated/` | Generator skenario sintetis (reproducible, seed 42) |