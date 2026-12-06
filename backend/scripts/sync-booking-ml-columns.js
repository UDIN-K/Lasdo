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

const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || '6b12ee150021c729a656';
const ENDPOINT =
  process.env.APPWRITE_ENDPOINT || 'https://sgp.cloud.appwrite.io/v1';
const API_KEY = process.env.APPWRITE_API_KEY || process.env.APPWRITE_FUNCTION_API_KEY;

// node-appwrite 32 tak lagi punya method attribute schema — pakai REST TablesDB.
async function listColumns() {
  const res = await fetch(
    `${ENDPOINT}/tablesdb/${DATABASE_ID}/tables/${TABLES.bookings}/columns`,
    {
      headers: {
        'X-Appwrite-Project': PROJECT_ID,
        'X-Appwrite-Key': API_KEY,
      },
    }
  );
  if (!res.ok) throw new Error(`listColumns gagal: HTTP ${res.status}`);
  const body = await res.json();
  return body.columns || [];
}

async function createColumn(type, payload) {
  const res = await fetch(
    `${ENDPOINT}/tablesdb/${DATABASE_ID}/tables/${TABLES.bookings}/columns/${type}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Appwrite-Project': PROJECT_ID,
        'X-Appwrite-Key': API_KEY,
      },
      body: JSON.stringify(payload),
    }
  );
  const body = await res.json().catch(() => ({}));
  if (res.status === 409) {
    console.log(`[=] kolom ${payload.key} sudah ada`);
    return null;
  }
  if (!res.ok) {
    throw new Error(
      `create column ${payload.key} gagal: HTTP ${res.status} ${body.message || ''}`
    );
  }
  return body;
}

async function waitColumnReady(key, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const col = (await listColumns()).find((c) => c.key === key);
    if (col && col.status === 'available') return true;
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

async function ensureAttributes() {
  const existing = await listColumns();
  const keys = new Set(existing.map((c) => c.key));
  for (const col of ML_STRING_COLUMNS) {
    if (keys.has(col.key)) continue;
    await createColumn('string', {
      key: col.key,
      size: col.size,
      required: false,
      default: null,
    });
    const ready = await waitColumnReady(col.key);
    console.log(
      `[+] kolom string dibuat: ${col.key}${ready ? '' : ' (masih processing — ulangi script)'}`
    );
  }
  for (const key of ML_BOOLEAN_COLUMNS) {
    if (keys.has(key)) continue;
    await createColumn('boolean', { key, required: false, default: null });
    const ready = await waitColumnReady(key);
    console.log(
      `[+] kolom boolean dibuat: ${key}${ready ? '' : ' (masih processing — ulangi script)'}`
    );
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