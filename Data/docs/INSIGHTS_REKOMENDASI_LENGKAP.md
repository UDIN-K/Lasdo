# Insight, Rekomendasi & Kesimpulan Lengkap — Lasdo Family Futsal

**Project**: Capstone Asah 2026 (Tim A26-CS150)  
**Data Scientist**: Muhamad Agung Somomiharjo (ds128b6y1057)  
**Tanggal**: 2026-12-11  
**Versi**: 1.0  
**Notebook Sumber**: `Data/notebooks/adjusment_table_analysis.ipynb`  
**Data Handoff**: `Data/docs/DATA_HANDOFF.md` v1.2

---

## 1. Latar Belakang Masalah UMKM

### 1.1 Profil UMKM
- **Nama**: Lasdo Family Futsal
- **Bidang**: Jasa penyewaan lapangan futsal indoor + gedung serbaguna (acara pernikahan, rapat, dll)
- **Target Customer**: Warga sekitar, remaja; target ekspansi → acara khusus (pernikahan, event korporat)
- **Lokasi**: Wilayah dengan potensi gangguan ORMAS (permintaan dana ilegal)

### 1.2 Proses Bisnis Saat Ini (Pre-Digital)
```
Customer → WhatsApp UMKM → Catat Manual (kertas) → Proses Pembayaran → Selesai
```

### 1.3 Masalah Prioritas #1 (Dikonfirmasi UMKM)
> **"Terkadang komunikasi via WhatsApp suka tidak terbaca oleh pihak UMKM"**

**Dampak**:
- Customer batal pesan karena tidak direspons
- Miskomunikasi → **bentrok jadwal** antar customer (double booking)
- Waktu terbuang untuk pencatatan manual
- Kesalahan pencatatan & pelayanan lambat

### 1.4 Keterbatasan Data
- **Tidak ada data historis booking nyata** dari UMKM
- Solusi: Data sintetis dari **Bike Sharing Dataset** (Washington D.C., 2011–2012) sebagai proxy
- Output: `data_booking_per_jam.csv` (13.158 baris, 2024-01 s.d. 2025-12)
- **⚠️ SELURUH DATA SINTETIS** — jangan untuk keputusan produksi/pricing nyata

---

## 2. 5 Pertanyaan Bisnis & Temuan Detail (EDA Periode 2025-06-30 – 2025-12-31)

> **Catatan**: EDA sengaja menggunakan 6 bulan terakhir (bukan full 2 tahun) untuk merefleksikan pola terkini.

---

### PERTANYAAN 1: Pola Okupansi Harian & Jam Operasional (Peak vs Off-Peak)

| Sub-pertanyaan | Temuan Kunci |
|----------------|--------------|
| **1.1 Jam puncak & sepi** | **Peak**: 20:00–21:00 (87.5% okupansi) • **Sepi**: 07:00–08:00 (12.4%) |
| **1.2 Distribusi per hari** | **Sabtu** paling sibuk (45.5%) • **Jumat** paling sepi (27.1%) |
| **1.3 Heatmap hari × jam** | Zona rawan bentrok: **17:00–22:00** (hari kerja & weekend) — >75% okupansi |
| **1.4 Idle capacity per blok** | **Pagi 06:00–12:00**: 83.5% kosong • **Siang 12:00–18:00**: 58.2% • **Malam 18:00–24:00**: 31.8% |

**Insight Operasional**:
- Malam hari kerja = *prime time* futsal rutin (komunitas kerja/sekolah)
- Pagi hari = *blue ocean* — potensi besar untuk segmen pelajar, komunitas ibu rumah tangga, latihan pagi
- Sistem booking **harus** lock slot otomatis di jam 17:00–22:00

---

### PERTANYAAN 2: Perbandingan Akhir Pekan & Hari Libur Nasional

| Metrik | Hari Kerja | Akhir Pekan | Selisih | Hari Libur Nasional |
|--------|------------|-------------|---------|---------------------|
| Okupansi rata-rata | 36.1% | **51.5%** | **+15.4 pp** | **52.6%** (+16.5% vs hari kerja) |
| Jam puncak | 19:00–21:00 | 18:00–21:00 (geser 1 jam lebih awal) | — | Sama dengan weekend |
| Volume booking | Baseline | **1.43×** | — | **1.46×** |

**Insight**:
- Long weekend (libur berdekatan weekend) = **lonjakan ekstrem** — butuh *early reservation window* (buka 30 hari sebelum)
- Tarif & slot operasional **harus beda** weekday vs weekend/holiday
- Promo *early-bird* untuk libur nasional efektif mengunci revenue jauh hari

---

### PERTANYAAN 3: Analisis Segmen Penggunaan (Futsal vs Acara)

| Metrik | Futsal (Rutin) | Acara / Gedung Serbaguna |
|--------|----------------|---------------------------|
| **Proporsi jam terisi** | 48.9% | **51.1%** |
| **Hari favorit** | Senin–Jumat malam | Sabtu–Minggu siang–malam; hari kerja siang |
| **Durasi rata-rata** | 1.8 jam | **3.2 jam** |
| **Konflik slot (17–22)** | Prime time | **23% kasus acara masuk slot ini** |

**Insight Bisnis**:
- ✅ Target UMKM "tingkatkan penyewaan acara" **sudah tercapai** (51.1% > 48.9%)
- **Durasi beda** → sistem butuh aturan blok waktu & jeda persiapan yang berbeda:
  - Futsal: slot 1–2 jam, jeda 0–15 menit
  - Acara: blok 3–5 jam, jeda 30–60 menit (setup/teardown)
- **Auto-block** slot 17:00–22:00 untuk acara besar (kecuali dikunci manual oleh admin)

---

### PERTANYAAN 4: Dampak Faktor Musim (Kemarau vs Hujan)

| Musim | Okupansi Rata-rata | Perbedaan |
|-------|-------------------|-----------|
| Kemarau | 34.3% | Baseline |
| Hujan | 34.6% | **+0.3 pp (tidak signifikan)** |

**Analisis Lanjutan**:
- **Tidak ada pergeseran** distribusi `slot_jam` antar musim
- Proporsi Futsal vs Acara **stabil** di kedua musim
- **Kesimpulan**: Lapangan **indoor menetralkan cuaca** — variabel `musim` **tidak prediktif** untuk forecasting

**Rekomendasi Teknis**: Buang `musim` dari fitur model; gunakan `is_libur_nasional` + `lag` features

---

### PERTANYAAN 5: Tren Bulanan & Kesiapan Forecasting (Time Series)

| Bulan | Okupansi | Catatan |
|-------|----------|---------|
| Juli 2025 | 35.2% | Baseline |
| Agustus 2025 | 37.8% | Libur sekolah |
| **September 2025** | **40.7%** | **Puncak** (libur + cuaca panas) |
| Oktober 2025 | 38.1% | Turun ringan |
| November 2025 | 36.4% | Normalisasi |
| Desember 2025 | 39.8% | Akhir tahun / libur panjang |

**Kestabilan Pola Mingguan (Autokorelasi Lag-7)**:
- Korelasi `r = 0.195` → **LEMAH**
- Pola mingguan **tidak cukup stabil** untuk forecasting andal hanya dengan lag-7
- Butuh fitur tambahan: `rolling_mean_7`, `lag_1`, `is_libur_nasional`, `ada_booking_event`

**Kualitas Data (Validasi 10/10 ✅)**:
- Missing values: 0
- Duplikat `tanggal`+`slot_jam`: 0
- Grid lengkap: 366 hari × 18 slot = 6.588 rows/tahun
- `jumlah_booking == status_terisi`: 100% konsisten
- Semua kolom kategorikal valid

---

## 3. Rekomendasi Bisnis & Penyelesaian Masalah Utama

### 3.1 Solusi Produk: Website Booking (Menjawab Masalah WhatsApp Missed + Bentrok)

| Masalah UMKM | Solusi Produk | Manfaat |
|--------------|---------------|---------|
| WhatsApp tidak terbaca | **Website real-time** — customer lihat ketersediaan & booking mandiri 24/7 | 0% missed message |
| Catatan manual kertas | **Database terpusat** — semua booking tersimpan otomatis | 0% kesalahan catat |
| Bentrok jadwal (double booking) | **Slot lock otomatis** — slot tereksekusi = unavailable real-time | 0% bentrok |
| Tidak ada monitoring terpusat | **Dashboard UMKM** — kalender, notifikasi, status bayar | Visibility penuh |
| Pembayaran via chat | **Integrasi payment gateway** — bukti bayar tercatat sistem | Reconciliation otomatis |

**Arsitektur Data Flow**:
```
Customer (Website) → API Booking → DB (locked slot) → Dashboard UMKM (real-time)
                                      ↓
                            Model ML (prediksi occupancy)
                                      ↓
                            Endpoint /recommend/promo-slots (off-peak)
```

---

### 3.2 Strategi Operasional & Pemasaran (Data-Driven)

| Prioritas | Aksi | Target | KPI Sukses |
|-----------|------|--------|------------|
| **1. Isi Off-Peak** | Promo *Morning Futsal* 06:00–12:00 (diskon 25–30%, paket bulanan pelajar) | Naikkan okupansi pagi dari 16.5% → 35% | Utilisasi pagi ≥ 35% |
| **2. Kunci Prime Time** | Paket berlangganan malam 17:00–22:00 (weekly/monthly, prioritas booking) | Recurring revenue, lock slot prime | Retention ≥ 80% bulanan |
| **3. Upsell Acara** | Paket *Acara Tiered*: Basic (3 jam), Standard (5 jam + sound), Premium (full day + catering) | ARPU acara naik 40% | Rata-rata durasi acara ≥ 4 jam |
| **4. Cegah Konflik** | Aturan sistem: *buffer 30 menit* wajib antar booking acara↔futsal di 17:00–22:00 | 0% bentrok jadwal | Double-booking = 0 |
| **5. Early Revenue** | Buka reservasi libur nasional & long weekend **30 hari sebelum** (early-bird 10% off) | Cashflow awal, planning ops | 50% slot libur terisi H-14 |

---

### 3.3 Machine Learning untuk Tim Gen AI

#### Model 1: Hourly Occupancy Classification (XGBClassifier)
| Metrik | Nilai |
|--------|-------|
| **ROC-AUC** | **0.8298** |
| **Accuracy** | **81.03%** |
| Brier Score | 0.1423 |
| Log Loss | 0.4478 |
| **Fitur Final** | `slot_jam`, `is_weekend`, `is_libur_nasional` |
| Data Latih/Uji | 6.300 rows (split temporal) |

**Interpretasi**: Model baik membedakan slot terisi/kosong. Fitur `slot_jam` paling dominan (jam operasional), diikuti weekend & libur.

#### Model 2: Daily Volume Regression (XGBRegressor)
| Metrik | Nilai |
|--------|-------|
| **MAE** | **1.09 jam** |
| **RMSE** | **1.39 jam** |
| **Fitur Final** | `ada_booking_event`, `is_weekend`, `is_libur_nasional`, `lag_1`, `musim_bin` |
| Data Latih/Uji | 358 rows (agregat harian) |

**Interpretasi**: Error ~1 jam/hari — cukup untuk *capacity planning* harian. Fitur `ada_booking_event` paling prediktif (acara = blok penuh).

#### Rekomendasi Feature Engineering Lanjutan
```python
# Tambahkan untuk stabilitas forecasting
df['lag_7'] = df.groupby('slot_jam')['status_terisi'].shift(7)
df['rolling_mean_7'] = df.groupby('slot_jam')['status_terisi'].shift(1).rolling(7).mean()
df['lag_1'] = df.groupby('slot_jam')['status_terisi'].shift(1)  # untuk model daily
# BUANG: 'musim' (tidak prediktif), 'hari' (redundan dengan is_weekend + slot_jam)
```

#### Split Temporal Direkomendasikan
| Set | Periode | Hari | Tujuan |
|-----|---------|------|--------|
| Train | 2024-01-01 – 2024-10-31 | 305 | Training |
| Validation | 2024-11-01 – 2024-12-31 | 61 | Hyperparameter tuning |
| Test | 2025-01-01 – 2025-06-30 | 181 | Evaluasi final pre-prod |
| Holdout | 2025-07-01 – 2025-12-31 | 184 | Monitoring produksi |

---

## 4. API Contract Siap Pakai (Untuk Tim Full-stack & Gen AI)

Lihat detail lengkap di `DATA_HANDOFF.md` → Section **Format JSON untuk API / Frontend Integration**

### Endpoint 1: Prediksi Occupancy 7 Hari
```http
POST /api/v1/predict/occupancy
{
  "tanggal_mulai": "2025-12-08",
  "hari_ke_depan": 7,
  "slot_jam": [6, 7, 8, ..., 23]
}
```
**Response**: `predicted_probability`, `predicted_status` (0/1), `confidence` (high/medium/low)

---

## 5. Batasan, Risiko & Catatan Penting

| Kategori | Detail | Mitigasi |
|----------|--------|----------|
| **Data Sintetis** | 100% dummy (Bike Sharing proxy) | **Jangan** untuk pricing/keputusan produksi; validasi dgn data nyata ASAP |
| **Domain Gap** | Bike Sharing (komuter, cuaca DC) ≠ Futsal Indonesia (indoor, musiman libur) | Retrain model saat data nyata ≥ 500 booking |
| **Single Court** | `jumlah_booking` max 1/slot → jika multi-court nanti, ubah jadi count | Desain skema DB fleksibel dari awal |
| **ORMAS Risk** | Wilayah UMKM ada gangguan ORMAS | Sistem digital mengurangi interaksi fisik/tunai; logging audit trail |
| **Adopsi UMKM** | Pemilik mungkin tidak tech-savvy | UI sederhana, bahasa Indonesia, training hands-on, PIC Christino (anak pemilik) |
| **Model Drift** | Pola booking berubah seiring waktu | Retrain otomatis bulanan; monitoring Brier Score & MAE di holdout set |

---

## 6. Kesimpulan Eksekutif

> **Masalah Utama**: WhatsApp missed message + pencatatan manual → bentrok jadwal + kehilangan pesanan.
> 
> **Solusi**: **Website Booking real-time + Slot Lock otomatis + Dashboard UMKM** — menghilangkan WhatsApp sebagai bottleneck.
> 
> **Insight Data Kunci**:
> 1. **Prime time**: 17:00–22:00 (87% okupansi di 20:00) → kunci dengan subscription
> 2. **Blue ocean**: 06:00–12:00 (83% kosong) → isi dengan promo pelajar/komunitas
> 3. **Acara > Futsal** (51% vs 49%) → target gedung serbaguna **tercapai**, fokus upsell tiered
> 4. **Musim tidak berpengaruh** (indoor) → buang dari model
> 5. **Model ML siap pakai**: Hourly AUC 0.83, Daily MAE 1.09 jam → integrasikan ke dashboard
> 
> **Next Step**: Full-stack bangun Website + Dashboard; Gen AI integrasikan ML API; DS validasi & retrain saat data nyata masuk.

---

## 7. Lampiran: File Terkait

| File | Lokasi | Deskripsi |
|------|--------|-----------|
| Notebook Utama | `Data/notebooks/adjusment_table_analysis.ipynb` | Full EDA, modeling, conclusion (updated) |
| Data Handoff | `Data/docs/DATA_HANDOFF.md` v1.2 | Spesifikasi teknis untuk tim Gen AI & Full-stack (Rekomendasi) |
| Data Sintetis 2024–2025 | `Data/dataset/processed/data_booking_per_jam.csv` | 13.158 rows, 12 kolom |
| Data Sintetis 2026 | `Data/dataset/generated/data_booking_per_jam_asumsi_2026.csv` | 6.570 rows untuk inferensi |
| Generator 2026 | `Data/dataset/generated/generate_asumsi_booking.py` | Reproducible synthetic data generator |
| Dashboard | `Data/dashboard/dashboard.py` | Streamlit monitoring & prediksi |
| Interview Template | `Data/docs/Copy of [Asah 2026] Template Interview dan Use Case UMKM.md` | Hasil wawancara UMKM (23 Okt 2026) |

---

## 8. Kontak & Iterasi

| Butuh | Hubungi |
|-------|---------|
| Penjelasan insight / rekomendasi | **Data Scientist**: Muhamad Agung Somomiharjo (magungsomomiharjo@gmail.com) |
| Integrasi API / Format JSON | **Backend Engineer** (Tim Full-stack) |
| Validasi UMKM / User Testing | **PIC UMKM**: Christino Hirasdo Wiryawan (0888-098-76020, christinohirasdo@gmail.com) |

---

*Dokumen ini di-generate dari analisis notebook `adjusment_table_analysis.ipynb` dan `DATA_HANDOFF.md`. Untuk detail visualisasi, kode EDA, dan metodologi modeling lengkap, buka notebook tersebut.*