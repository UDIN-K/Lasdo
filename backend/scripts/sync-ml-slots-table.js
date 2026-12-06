/**
 * Tabel `ml_slots` di TablesDB — dataset siap-training dengan 12 kolom PERSIS
 * list_kolom.json tim Data Science (nama sama, tanpa alias):
 *   tanggal, hari, musim, jam_mulai, jam_selesai, slot_jam, is_weekend,
 *   is_libur_nasional, jenis_penggunaan, jumlah_booking, status_terisi,
 *   sumber_data
 *
 * Agregasi dari tabel `bookings`: satu baris per (tanggal, slot_jam, jenis).
 *   jumlah_booking = booking tidak dibatalkan pada slot itu
 *   status_terisi  = 1 bila ada booking aktif, 0 bila tidak
 *   sumber_data    = 'booking' (data riil aplikasi)
 *
 * Idempotensi: row id = `<tanggal>_<slot>_<jenis>` → aman diulang (upsert).
 * Jalankan dari folder backend:
 *   APPWRITE_API_KEY=standard_xxx node scripts/sync-ml-slots-table.js
 */
require('dotenv').config();
const sdkNode = require('node-appwrite');
const { sdk, DATABASE_ID, listAll } = require('../src/db/tablesdb');
const { deriveBookingFeatures } = require('../src/services/mlFeatures');

const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || '6b12ee150021c729a656';
const ENDPOINT =
  process.env.APPWRITE_ENDPOINT || 'https://sgp.cloud.appwrite.io/v1';
const API_KEY = process.env.APPWRITE_API_KEY || process.env.APPWRITE_FUNCTION_API_KEY;

const TABLE_ID = 'ml_slots';

// node-appwrite 32 tak punya method skema tabel — REST TablesDB.
const client = new sdkNode.Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID).setKey(API_KEY);
const restTables = new sdkNode.TablesDB(client);

const COLUMNS = [
  { type: 'string', key: 'tanggal', size: 10 },
  { type: 'string', key: 'hari', size: 16 },
  { type: 'string', key: 'musim', size: 16 },
  { type: 'string', key: 'jam_mulai', size: 16 },
  { type: 'string', key: 'jam_selesai', size: 16 },
  { type: 'string', key: 'slot_jam', size: 16 },
  { type: 'boolean', key: 'is_weekend', default: null },
  { type: 'boolean', key: 'is_libur_nasional', default: null },
  { type: 'string', key: 'jenis_penggunaan', size: 32 },
  { type: 'integer', key: 'jumlah_booking', default: 0 },
  { type: 'integer', key: 'status_terisi', default: 0 },
  { type: 'string', key: 'sumber_data', size: 16 },
];

async function rest(method, path, body) {
  const res = await fetch(`${ENDPOINT}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Appwrite-Project': PROJECT_ID,
      'X-Appwrite-Key': API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function columnReady(key, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { json } = await rest('GET', `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/columns/${key}`);
    if (json.status === 'available') return true;
    if (json.status === 'failed') throw new Error(`kolom ${key} gagal: ${json.error}`);
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`kolom ${key} masih processing setelah 90s — ulangi script`);
}

async function ensureTable() {
  const { status, json } = await rest('POST', `/tablesdb/${DATABASE_ID}/tables`, {
    tableId: TABLE_ID,
    name: 'ml_slots',
    permissions: ['read("any")'],
  });
  if (status === 201 || status === 200) {
    console.log('[+] tabel ml_slots dibuat');
  } else if (status === 409) {
    console.log('[=] tabel ml_slots sudah ada');
  } else {
    throw new Error(`create table gagal: HTTP ${status} ${json.message || ''}`);
  }
}

async function ensureColumns() {
  for (const col of COLUMNS) {
    const existing = await rest(
      'GET',
      `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/columns/${col.key}`
    );
    if (existing.json.status === 'available') continue;
    if (existing.status === 404 || existing.json.code === 404) {
      const payload =
        col.type === 'string'
          ? { key: col.key, size: col.size, required: false, default: null }
          : { key: col.key, required: false, default: col.default ?? null };
      const { status, json } = await rest(
        'POST',
        `/tablesdb/${DATABASE_ID}/tables/${TABLE_ID}/columns/${col.type}`,
        payload
      );
      // 201/202 = diterima (kolom dibuat async), 409 = sudah ada.
      if (![201, 202, 409].includes(status)) {
        throw new Error(`create kolom ${col.key}: HTTP ${status} ${json.message || ''}`);
      }
    }
    await columnReady(col.key);
    console.log(`[+] kolom ${col.key} siap`);
  }
}

function slug(s) {
  return String(s).replace(/[^0-9a-zA-Z]/g, '_');
}

async function syncRows() {
  const bookings = await listAll('bookings');
  const slots = new Map();
  for (const row of bookings) {
    const features =
      row.hari && row.slot_jam
        ? {
            hari: row.hari,
            musim: row.musim,
            slot_jam: row.slot_jam,
            is_weekend: Boolean(row.is_weekend),
            is_libur_nasional: Boolean(row.is_libur_nasional),
            jenis_penggunaan: row.jenis_penggunaan,
          }
        : deriveBookingFeatures({
            date: row.date,
            start_hour: row.start_hour,
            end_hour: row.end_hour,
            service_type: row.service_type,
          });

    const key = `${row.date}|${features.slot_jam}|${features.jenis_penggunaan}`;
    if (!slots.has(key)) {
      slots.set(key, {
        tanggal: String(row.date),
        hari: features.hari,
        musim: features.musim,
        jam_mulai: features.slot_jam.split('-')[0],
        jam_selesai: features.slot_jam.split('-')[1],
        slot_jam: features.slot_jam,
        is_weekend: features.is_weekend,
        is_libur_nasional: features.is_libur_nasional,
        jenis_penggunaan: features.jenis_penggunaan,
        jumlah_booking: 0,
        status_terisi: 0,
        sumber_data: 'booking',
        _id: slug(key),
      });
    }
    if (row.booking_status !== 'Dibatalkan') {
      const slot = slots.get(key);
      slot.jumlah_booking += 1;
      slot.status_terisi = 1;
    }
  }

  let written = 0;
  for (const slot of slots.values()) {
    const { _id, ...data } = slot;
    await restTables.upsertRow(DATABASE_ID, TABLE_ID, _id, data, [
      'read("any")',
    ]);
    written += 1;
  }
  console.log(`[*] sinkron selesai — ${written} baris ml_slots (dari ${bookings.length} booking)`);
}

(async () => {
  await ensureTable();
  await ensureColumns();
  await syncRows();
  console.log('[✓] ml_slots siap dipakai tim Data Science');
})().catch((err) => {
  console.error('[x] gagal:', err.message);
  process.exit(1);
});