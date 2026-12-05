/**
 * Seed data demo ke Appwrite TablesDB.
 * Jalankan dari root repo setelah env diset (APPWRITE_API_KEY):
 *   node backend/scripts/seed-demo.js
 */
const { tablesDB, sdk, DATABASE_ID, TABLES, listAll } = require('../src/db/tablesdb');
const { generateBookingCode } = require('../src/utils/bookingCodeGenerator');
const { getPricing } = require('../src/services/pricingService');

const DEMO_BOOKINGS = [
  {
    service_type: 'Futsal',
    customer_name: 'Rina Kartika',
    phone_number: '081234567890',
    customer_email: 'rina@example.com',
    date: '2026-12-10',
    start_hour: 19,
    duration: 2,
    booking_status: 'Menunggu Konfirmasi',
    payment_status: 'Belum Bayar',
    payment_method: 'QRIS',
    event_notes: '',
  },
  {
    service_type: 'Serbaguna',
    customer_name: 'Budi Santoso',
    phone_number: '081298765432',
    customer_email: 'budi@example.com',
    date: '2026-12-11',
    start_hour: 9,
    duration: 3,
    booking_status: 'Dikonfirmasi',
    payment_status: 'Sudah Bayar',
    payment_method: 'QRIS',
    event_notes: 'Turnamen antar RT',
  },
  {
    service_type: 'Futsal',
    customer_name: 'Sari Dewi',
    phone_number: '085611223344',
    customer_email: 'sari@example.com',
    date: '2026-12-12',
    start_hour: 7,
    duration: 1,
    booking_status: 'Menunggu Konfirmasi',
    payment_status: 'Belum Bayar',
    payment_method: 'QRIS',
    event_notes: '',
  },
];

async function main() {
  if (!process.env.APPWRITE_API_KEY) {
    console.error(
      'APPWRITE_API_KEY belum diset. Set env dulu (lihat .env backend) lalu ulangi.'
    );
    process.exit(1);
  }

  const pricing = await getPricing();
  console.log('Pricing siap:', pricing);

  const existing = await listAll(TABLES.bookings, []);
  if (existing.length > 0) {
    console.log(`Tabel bookings sudah punya ${existing.length} baris — seed dilewati.`);
    return;
  }

  for (const demo of DEMO_BOOKINGS) {
    const pricePerHour =
      demo.service_type === 'Futsal'
        ? demo.start_hour >= 18 || [0, 6].includes(new Date(demo.date).getDay())
          ? pricing.futsal_night_weekend
          : pricing.futsal_day
        : pricing.serbaguna;

    const now = new Date().toISOString();
    const row = await tablesDB.createRow(DATABASE_ID, TABLES.bookings, sdk.ID.unique(), {
      booking_code: generateBookingCode(demo.date),
      ...demo,
      end_hour: demo.start_hour + demo.duration,
      locked_price_per_hour: pricePerHour,
      total_price: pricePerHour * demo.duration,
      virtual_account_number: '',
      created_at: now,
      updated_at: now,
    });
    console.log('Seeded:', row.booking_code, row.customer_name);
  }

  const total = await listAll(TABLES.bookings, []);
  console.log(`Selesai. Total bookings sekarang: ${total.length}`);
}

main().catch((err) => {
  console.error('Seed gagal:', err.message);
  process.exit(1);
});