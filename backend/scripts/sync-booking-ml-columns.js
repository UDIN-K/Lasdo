/**
 * Sinkronisasi kolom dataset ML di tabel `bookings` (TablesDB).
 * Kolom mengikuti list_kolom.json tim Data Science:
 *   tanggal, hari, musim, jam_mulai, jam_selesai, slot_jam, is_weekend,
 *   is_libur_nasional, jenis_penggunaan  → ditambahkan ke tabel booking
 *   (jumlah_booking, status_terisi, sumber_data = kolom agregat, diisi saat ekspor CSV).
 *
 * Jalankan dari folder backend dengan env lengkap (APPWRITE_API_KEY wajib):
 *   APPWRITE_API_KEY=standard_xxx node scripts/sync-booking-ml-columns.js
 * Nilai turunan dihitung dari date/start_hour/end_hour/service_type yang sudah ada,
 * jadi booking lama otomatis ter-backfill lewat script ini.
 */
require('dotenv').config();
const { tablesDB, DATABASE_ID, TABLES, listAll } = require('../src/db/tablesdb');
const { deriveBookingFeatures } = require('../src/services/mlFeatures');

const ML_STRING_COLUMNS = [
  { key: 'hari', size: 16 },
  { key: 'musim', size: 16 },
  { key: 'slot_jam', size: 16 },
  { key: 'jenis_penggunaan', size: 32 },
];
const ML_BOOLEAN_COLUMNS = [
  'is_weekend',
  'is_libur_nasional',
];

async function existingKeys() {
  const cols = await tablesDB.listColumns(DATABASE_ID, TABLES.bookings);
  return new Set((cols.columns || cols.rows || []).map((c) => c.key));
}

async function ensureAttributes() {
  const keys = await existingKeys();
  for (const col of ML_STRING_COLUMNS) {
    if (keys.has(col.key)) continue;
    await tablesDB.createStringAttribute(
      DATABASE_ID,
      TABLES.bookings,
      col.key,
      col.size,
      false,
      null
    );
    console.log(`[+] kolom string dibuat: ${col.key}`);
  }
  for (const key of ML_BOOLEAN_COLUMNS) {
    if (keys.has(key)) continue;
    await tablesDB.createBooleanAttribute(
      DATABASE_ID,
      TABLES.bookings,
      key,
      false,
      null
    );
    console.log(`[+] kolom boolean dibuat: ${key}`);
  }
}

async function backfill() {
  const rows = await listAll(TABLES.bookings);
  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    if (
      row.hari &&
      row.musim &&
      row.slot_jam &&
      row.jenis_penggunaan &&
      typeof row.is_weekend === 'boolean' &&
      typeof row.is_libur_nasional === 'boolean'
    ) {
      skipped += 1;
      continue;
    }
    const features = deriveBookingFeatures({
      date: row.date,
      start_hour: row.start_hour,
      end_hour: row.end_hour,
      service_type: row.service_type,
    });
    await tablesDB.updateRow(
      DATABASE_ID,
      TABLES.bookings,
      row.id,
      features
    );
    updated += 1;
  }
  console.log(
    `[*] backfill selesai — diupdate ${updated} baris, dilewati ${skipped}`
  );
}

(async () => {
  await ensureAttributes();
  await backfill();
  console.log('[✓] kolom ML tabel bookings sinkron');
})().catch((err) => {
  console.error('[x] gagal:', err.message);
  process.exit(1);
});