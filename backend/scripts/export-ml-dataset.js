/**
 * Ekspor dataset ML dari tabel `bookings` → CSV dengan urutan kolom PERSIS
 * list_kolom.json tim Data Science:
 *   tanggal,hari,musim,jam_mulai,jam_selesai,slot_jam,is_weekend,
 *   is_libur_nasional,jenis_penggunaan,jumlah_booking,status_terisi,sumber_data
 *
 * Agregasi per (tanggal, slot_jam):
 *   jumlah_booking  = jumlah booking tidak dibatalkan pada slot itu
 *   status_terisi   = 1 bila ada booking aktif, 0 bila slot kosong
 *   sumber_data     = 'booking' (data riil dari aplikasi)
 *
 * Jalankan dari folder backend:
 *   APPWRITE_API_KEY=standard_xxx node scripts/export-ml-dataset.js [output.csv]
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { TABLES, listAll } = require('../src/db/tablesdb');
const { deriveBookingFeatures } = require('../src/services/mlFeatures');

// Urutan kolom resmi (sumber kebenaran: ~/Downloads/list_kolom.json)
const KOLOM = [
  'tanggal',
  'hari',
  'musim',
  'jam_mulai',
  'jam_selesai',
  'slot_jam',
  'is_weekend',
  'is_libur_nasional',
  'jenis_penggunaan',
  'jumlah_booking',
  'status_terisi',
  'sumber_data',
];

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function padHour(h) {
  return String(h).padStart(2, '0');
}

(async () => {
  const outArg = process.argv[2];
  const outFile = path.resolve(
    outArg ||
      path.join(
        __dirname,
        '..',
        '..',
        'Data',
        'dataset',
        'export_booking_ml.csv'
      )
  );

  const rows = await listAll(TABLES.bookings, [
    // semua status dibawa; pembatalan dikurangi dari jumlah_booking saja
  ]);

  const slots = new Map();
  for (const row of rows) {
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

    const key = `${row.date}|${features.slot_jam}`;
    if (!slots.has(key)) {
      slots.set(key, {
        tanggal: row.date,
        hari: features.hari,
        musim: features.musim,
        jam_mulai: `${padHour(row.start_hour)}:00`,
        jam_selesai: `${padHour(row.end_hour)}:00`,
        slot_jam: features.slot_jam,
        is_weekend: features.is_weekend,
        is_libur_nasional: features.is_libur_nasional,
        jenis_penggunaan: features.jenis_penggunaan,
        jumlah_booking: 0,
        status_terisi: 0,
        sumber_data: 'booking',
      });
    }
    const slot = slots.get(key);
    if (row.booking_status !== 'Dibatalkan') {
      slot.jumlah_booking += 1;
      slot.status_terisi = 1;
    }
  }

  const lines = [KOLOM.join(',')];
  const ordered = [...slots.values()].sort((a, b) =>
    `${a.tanggal}${a.slot_jam}` < `${b.tanggal}${b.slot_jam}` ? -1 : 1
  );
  for (const slot of ordered) {
    lines.push(
      KOLOM.map((k) =>
        csvCell(typeof slot[k] === 'boolean' ? (slot[k] ? 1 : 0) : slot[k])
      ).join(',')
    );
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, lines.join('\n') + '\n');
  console.log(
    `[✓] ekspor ${ordered.length} slot → ${outFile}\n    header: ${lines[0]}`
  );
})().catch((err) => {
  console.error('[x] gagal ekspor:', err.message);
  process.exit(1);
});