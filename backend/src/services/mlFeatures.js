// Fitur turunan untuk dataset ML — kolom mengikuti ~/Downloads/list_kolom.json
// (tim Data Science): tanggal, hari, musim, jam_mulai, jam_selesai, slot_jam,
// is_weekend, is_libur_nasional, jenis_penggunaan, jumlah_booking,
// status_terisi, sumber_data. Kolom agregat (jumlah_booking, status_terisi,
// sumber_data) diisi saat ekspor CSV, bukan per baris booking.

const HARI = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

// Daftar awal libur nasional Indonesia 2026 (YYYY-MM-DD). Bisa ditambah via
// env EXTRA_HOLIDAYS (dipisah koma). Sesuaikan dengan libur daerah bila perlu.
const LIBUR_NASIONAL_2026 = [
  '2026-01-01', // Tahun Baru Masehi
  '2026-02-17', // Imlek
  '2026-03-19', // Nyepi
  '2026-03-20', // Idul Fitri 1447 H
  '2026-03-21', // Idul Fitri 1447 H (hari kedua)
  '2026-05-01', // Hari Buruh
  '2026-05-27', // Idul Adha 1447 H
  '2026-05-31', // Waisak
  '2026-06-01', // Hari Lahir Pancasila
  '2026-08-17', // HUT RI
  '2026-12-25', // Hari Natal
];

function parseDate(dateStr) {
  // dateStr 'YYYY-MM-DD' → Date lokal (hindari geser zona waktu UTC).
  const d = String(dateStr).split('-');
  return new Date(Number(d[0]), Number(d[1]) - 1, Number(d[2]));
}

function extraHolidays() {
  return (process.env.EXTRA_HOLIDAYS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function holidaySet() {
  return new Set([...LIBUR_NASIONAL_2026, ...extraHolidays()]);
}

function toHourLabel(hour) {
  const h = Number(hour);
  return `${String(h).padStart(2, '0')}:00`;
}

// Fungsi utama: hitung semua kolom turunan untuk satu baris booking.
function deriveBookingFeatures({ date, start_hour, end_hour, service_type }) {
  const d = parseDate(date);
  const hari = HARI[d.getDay()];
  const month = d.getMonth() + 1; // 1-12
  let musim;
  if (month >= 4 && month <= 9) {
    musim = 'kemarau'; // April–September
  } else {
    musim = 'hujan'; // Oktober–Maret
  }
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;
  const slotJam = `${toHourLabel(start_hour)}-${toHourLabel(end_hour)}`;
  const jenisPenggunaan =
    service_type === 'serbaguna' ? 'Gedung Serbaguna' : 'Futsal';

  return {
    hari,
    musim,
    slot_jam: slotJam,
    is_weekend: isWeekend,
    is_libur_nasional: holidaySet().has(String(date)),
    jenis_penggunaan: jenisPenggunaan,
  };
}

module.exports = {
  deriveBookingFeatures,
  LIBUR_NASIONAL_2026,
  HARI,
  toHourLabel,
};