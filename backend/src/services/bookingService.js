const { tablesDB, sdk, DATABASE_ID, TABLES, listAll } = require('../db/tablesdb');
const {
  OPERATIONAL_HOURS,
  BOOKING_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  BANK_TRANSFER_INFO,
} = require('../config/constants');
const { generateBookingCode } = require('../utils/bookingCodeGenerator');
const { getPricing } = require('./pricingService');
const { calculateRentalPrice } = require('../utils/priceCalculator');
const { deriveBookingFeatures } = require('./mlFeatures');
const {
  expireBookingIfNeeded,
  sweepExpiredBookings,
  withPaymentDeadline,
} = require('./paymentExpiry');

// Validasi format nomor HP Indonesia (+62 / 62 / 08, min 9 digit, max 14 digit)
function isValidIndonesianPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const cleanPhone = phone.replace(/[\s\-]/g, '');
  const regex = /^(?:\+62|62|0)8[1-9][0-9]{6,11}$/;
  return regex.test(cleanPhone);
}

function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function normalizePaymentMethod(method) {
  if (!method || typeof method !== 'string') return 'QRIS';
  const cleaned = method.trim().toLowerCase();
  if (cleaned === 'qris') return 'QRIS';
  if (
    cleaned === 'transfer bank' ||
    cleaned === 'transfer_bank' ||
    cleaned === 'bank_transfer' ||
    cleaned === 'bank' ||
    cleaned === 'transfer'
  ) {
    return 'Transfer Bank';
  }
  return null;
}

function buildPaymentDetails(booking) {
  if (booking.payment_method === 'Transfer Bank') {
    return {
      method: 'Transfer Bank',
      bankName: BANK_TRANSFER_INFO.bankName,
      accountNumber: BANK_TRANSFER_INFO.accountNumber,
      virtualAccount: booking.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount,
      accountHolder: BANK_TRANSFER_INFO.accountHolder,
      bookingCode: booking.booking_code,
      amount: booking.total_price,
      paymentStatus: booking.payment_status,
      bookingStatus: booking.booking_status,
    };
  }
  return {
    method: 'QRIS',
    merchantName: 'Lasdo Family Futsal',
    nmid: 'ID102026110015099',
    bookingCode: booking.booking_code,
    amount: booking.total_price,
    paymentStatus: booking.payment_status,
    bookingStatus: booking.booking_status,
  };
}

function cleanPhoneNumber(phone) {
  return phone.replace(/[\s\-]/g, '');
}

// Anti-abuse (booking spam): jeda minimum antar-pesanan per nomor HP dan
// batas pesanan aktif belum bayar. Nilai bisa dituning lewat env function.
const BOOKING_COOLDOWN_MINUTES = Number(process.env.BOOKING_COOLDOWN_MINUTES) > 0
  ? Number(process.env.BOOKING_COOLDOWN_MINUTES)
  : 10;
const MAX_ACTIVE_UNPAID_PER_PHONE = Number(process.env.MAX_ACTIVE_UNPAID_PER_PHONE) > 0
  ? Number(process.env.MAX_ACTIVE_UNPAID_PER_PHONE)
  : 2;

/**
 * Tolak pesanan baru kalau nomor HP sama baru saja membuat pesanan (cooldown)
 * atau sudah punya pesanan aktif yang belum dibayar (maks MAX_ACTIVE_UNPAID).
 * HTTP 429 supaya frontend tampilkan pesan "terlalu sering / selesaikan dulu".
 */
async function assertNotBookingAbuse(cleanPhone) {
  const existing = await listAll(TABLES.bookings, [
    sdk.Query.equal('phone_number', cleanPhone),
  ]);

  const nowMs = Date.now();

  const activeUnpaid = existing.filter(
    (b) => b.payment_status === 'Belum Bayar' && b.booking_status !== 'Dibatalkan'
  );
  if (activeUnpaid.length >= MAX_ACTIVE_UNPAID_PER_PHONE) {
    const err = new Error(
      `Nomor ${cleanPhone} masih punya ${activeUnpaid.length} pesanan aktif yang belum dibayar ` +
        `(maksimal ${MAX_ACTIVE_UNPAID_PER_PHONE}). Selesaikan pembayaran atau tunggu pesanan kedaluwarsa sebelum memesan lagi.`
    );
    err.statusCode = 429;
    throw err;
  }

  const recent = existing
    // Pesanan yang sudah hangus/dibatalkan tidak memblokir pesanan baru —
    // slotnya sudah bebas, pelanggan boleh langsung memesan ulang.
    .filter(
      (b) =>
        b.booking_status !== 'Dibatalkan' &&
        b.created_at &&
        Date.parse(b.created_at) + BOOKING_COOLDOWN_MINUTES * 60 * 1000 > nowMs
    )
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  if (recent.length > 0) {
    const lastCreated = Date.parse(recent[0].created_at);
    const waitSec = Math.max(30, Math.ceil((lastCreated + BOOKING_COOLDOWN_MINUTES * 60 * 1000 - nowMs) / 1000));
    const err = new Error(
      `Pesanan baru dari nomor ini baru saja dibuat. Tunggu sekitar ${waitSec} detik (cooldown ${BOOKING_COOLDOWN_MINUTES} menit antar-pesanan) atau hubungi pengelola bila mendesak.`
    );
    err.statusCode = 429;
    throw err;
  }
}

/**
 * Buat Pesanan Baru dengan Validasi & Pencegahan Bentrok
 */
async function createBooking(payload) {
  const {
    customer_name,
    phone_number,
    customer_email = '',
    date,
    start_hour,
    duration,
    service_type = 'futsal',
    payment_method = 'QRIS',
    event_notes = '',
  } = payload;

  // 1. Validasi Nama
  if (!customer_name || typeof customer_name !== 'string' || customer_name.trim().length < 2) {
    const err = new Error('Nama pemesan wajib diisi dengan minimal 2 karakter.');
    err.statusCode = 400;
    throw err;
  }

  // 2. Validasi Nomor Telepon
  if (!isValidIndonesianPhone(phone_number)) {
    const err = new Error(
      'Nomor telepon tidak valid. Gunakan format nomor HP Indonesia aktif (contoh: 08123456789 atau +628****6789).'
    );
    err.statusCode = 400;
    throw err;
  }

  // 2b. Validasi Email (jika diisi)
  const cleanedEmail = typeof customer_email === 'string' ? customer_email.trim() : '';
  if (cleanedEmail && !isValidEmail(cleanedEmail)) {
    const err = new Error('Format alamat email tidak valid (contoh: nama@email.com).');
    err.statusCode = 400;
    throw err;
  }

  // 2c. Validasi Metode Pembayaran (QRIS / Transfer Bank)
  const normalizedPaymentMethod = normalizePaymentMethod(payment_method);
  if (!normalizedPaymentMethod || !PAYMENT_METHODS.includes(normalizedPaymentMethod)) {
    const err = new Error('Metode pembayaran tidak valid. Pilih antara QRIS atau Transfer Bank.');
    err.statusCode = 400;
    throw err;
  }

  // 3. Validasi Tanggal
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const err = new Error('Format tanggal sewa tidak valid (wajib YYYY-MM-DD).');
    err.statusCode = 400;
    throw err;
  }

  // 4. Validasi Jam Mulai & Durasi Operasional
  const startH = parseInt(start_hour, 10);
  const dur = parseInt(duration, 10);

  if (isNaN(startH) || startH < OPERATIONAL_HOURS.MIN_SLOT || startH > OPERATIONAL_HOURS.MAX_SLOT) {
    const err = new Error(
      `Jam mulai sewa harus berada dalam jam operasional (${String(OPERATIONAL_HOURS.START).padStart(2, '0')}:00 s/d ${String(OPERATIONAL_HOURS.MAX_SLOT).padStart(2, '0')}:00).`
    );
    err.statusCode = 400;
    throw err;
  }

  if (isNaN(dur) || dur < 1) {
    const err = new Error('Durasi sewa minimal 1 jam.');
    err.statusCode = 400;
    throw err;
  }

  const endH = startH + dur;
  if (endH > OPERATIONAL_HOURS.END) {
    const err = new Error(
      `Total durasi sewa melebihi jam operasional tutup (${String(OPERATIONAL_HOURS.END).padStart(2, '0')}:00 WIB). Maksimal sewa hingga pukul ${String(OPERATIONAL_HOURS.END).padStart(2, '0')}:00.`
    );
    err.statusCode = 400;
    throw err;
  }

  // 4b. Anti-abuse: cooldown per nomor HP + batas pesanan aktif belum bayar.
  //     Mencegah satu nomor membanjiri slot/DB (booking fiktif, spam tester).
  const cleanedPhoneForGuard = cleanPhoneNumber(phone_number);
  await assertNotBookingAbuse(cleanedPhoneForGuard);

  // 5. Validasi Jenis Layanan
  const validService = service_type === 'serbaguna' ? 'serbaguna' : 'futsal';

  // 6. Pencegahan Bentrok Jadwal (Schedule Clash Prevention)
  // Bentrok jika: existing.start_hour < newEnd && existing.end_hour > newStart
  // Pesanan "Belum Bayar" yang sudah lewat timeout 10 menit dianggap hangus:
  // slotnya dilepas (baris ditandai Dibatalkan) supaya bisa dipesan orang lain.
  const overlappingBookings = await listAll(TABLES.bookings, [
    sdk.Query.equal('date', date),
    sdk.Query.notEqual('booking_status', 'Dibatalkan'),
    sdk.Query.lessThan('start_hour', endH),
    sdk.Query.greaterThan('end_hour', startH),
  ]);

  let conflictingBooking = null;
  for (const candidate of overlappingBookings) {
    const wasExpired = await expireBookingIfNeeded(candidate);
    if (!wasExpired) {
      conflictingBooking = candidate;
      break;
    }
  }

  if (conflictingBooking) {
    const clashService = conflictingBooking.service_type === 'futsal' ? 'Futsal' : 'Gedung Serbaguna';
    const err = new Error(
      `Jadwal bentrok! Slot jam ${String(conflictingBooking.start_hour).padStart(2, '0')}:00 - ${String(conflictingBooking.end_hour).padStart(2, '0')}:00 sudah terisi (${conflictingBooking.booking_code} - ${clashService}). Silakan pilih jam atau tanggal lain.`
    );
    err.statusCode = 409; // HTTP 409 Conflict
    err.conflictDetails = conflictingBooking;
    throw err;
  }

  // 7. Penguncian Harga Server-Side (Price Locking)
  const currentPricing = await getPricing();
  const priceResult = calculateRentalPrice({
    serviceType: validService,
    date,
    startHour: startH,
    duration: dur,
    pricing: currentPricing,
  });

  // 8. Generate Booking Code & Simpan ke DB
  const bookingCode = await generateBookingCode();
  const cleanedPhone = cleanPhoneNumber(phone_number);
  const virtualAccountNumber =
    normalizedPaymentMethod === 'Transfer Bank' ? BANK_TRANSFER_INFO.virtualAccount : '';
  const now = new Date().toISOString();
  // Deadline bayar 10 menit sejak created_at dihitung otomatis oleh paymentExpiry
  // (tidak menambah kolom baru di tabel, jadi aman dengan skema saat ini).

  const createdRow = await tablesDB.createRow(DATABASE_ID, TABLES.bookings, sdk.ID.unique(), {
    booking_code: bookingCode,
    service_type: validService,
    customer_name: customer_name.trim(),
    phone_number: cleanedPhone,
    customer_email: cleanedEmail,
    date,
    start_hour: startH,
    duration: dur,
    end_hour: endH,
    // Kolom turunan untuk dataset ML — harus sama dengan list_kolom.json tim DS.
    ...deriveBookingFeatures({ date, start_hour: startH, end_hour: endH, service_type: validService }),
    locked_price_per_hour: priceResult.lockedPricePerHour,
    total_price: priceResult.totalPrice,
    booking_status: 'Menunggu Konfirmasi',
    payment_status: 'Belum Bayar',
    payment_method: normalizedPaymentMethod,
    virtual_account_number: virtualAccountNumber,
    event_notes: event_notes ? event_notes.trim() : '',
    created_at: now,
    updated_at: now,
  });

  // 8b. Verify ulang persis setelah baris dibuat (cegah double-booking saat 2
  //     pesanan masuk di slot & detik yang sama — cek bentrok lalu create bukan
  //     operasi atomik). Kalau booking lain menang, baris ini di-rollback
  //     (hapus; gagal hapus → Dibatalkan) supaya slot langsung bebas lagi.
  const postVerify = await listAll(TABLES.bookings, [
    sdk.Query.equal('date', date),
    sdk.Query.notEqual('booking_status', 'Dibatalkan'),
    sdk.Query.lessThan('start_hour', endH),
    sdk.Query.greaterThan('end_hour', startH),
  ]);
  const others = postVerify
    .filter((b) => b.id !== createdRow.$id)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  if (others.length > 0) {
    try {
      await tablesDB.deleteRow(DATABASE_ID, TABLES.bookings, createdRow.$id);
    } catch (deleteErr) {
      await tablesDB
        .updateRow(DATABASE_ID, TABLES.bookings, createdRow.$id, {
          booking_status: 'Dibatalkan',
          updated_at: new Date().toISOString(),
        })
        .catch(() => {});
    }
    const winner = others[0];
    const winnerService = winner.service_type === 'futsal' ? 'Futsal' : 'Gedung Serbaguna';
    const err = new Error(
      `Jadwal bentrok! Slot jam ${String(winner.start_hour).padStart(2, '0')}:00 - ${String(winner.end_hour).padStart(2, '0')}:00 sudah terisi (${winner.booking_code} - ${winnerService}). Silakan pilih jam atau tanggal lain.`
    );
    err.statusCode = 409;
    err.conflictDetails = winner;
    throw err;
  }

  const createdBooking = withPaymentDeadline({
    ...createdRow,
    id: createdRow.$id,
  });
  delete createdBooking.$id;

  return {
    booking: createdBooking,
    priceBreakdown: priceResult.breakdown,
    paymentDetails: buildPaymentDetails(createdBooking),
    qrisDetails: {
      merchantName: 'Lasdo Family Futsal',
      nmid: 'ID102026110015099',
      bookingCode,
      amount: priceResult.totalPrice,
      paymentStatus: 'Belum Bayar',
    },
  };
}

/**
 * Pencarian Status Pesanan & Pembayaran (QRIS / Transfer Bank) untuk Customer
 */
async function lookupBooking(query) {
  if (!query || typeof query !== 'string' || query.trim().length === 0) {
    const err = new Error('Masukkan kode booking atau nomor telepon.');
    err.statusCode = 400;
    throw err;
  }

  const cleanQ = query.trim();
  const cleanPhone = cleanQ.replace(/[\s\-]/g, '');

  const byCode = await listAll(TABLES.bookings, [
    sdk.Query.equal('booking_code', cleanQ.toUpperCase()),
  ]);
  const byPhone = await listAll(TABLES.bookings, [sdk.Query.equal('phone_number', cleanPhone)]);
  const byPhone2 = cleanPhone !== cleanQ
    ? await listAll(TABLES.bookings, [sdk.Query.equal('phone_number', cleanQ)])
    : [];

  const dedupe = new Map();
  for (const row of [...byCode, ...byPhone, ...byPhone2]) {
    dedupe.set(row.id, row);
  }
  const sorted = [...dedupe.values()].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.start_hour !== b.start_hour) return b.start_hour - a.start_hour;
    return a.id < b.id ? 1 : -1;
  });

  if (!sorted || sorted.length === 0) {
    return null;
  }

  // Sapu kedaluwarsa supaya status yang tampil akurat & slot bebas lagi.
  const matches = await sweepExpiredBookings(sorted);

  const booking = matches[0];

  return {
    ...withPaymentDeadline(booking),
    matches: matches.map((b) =>
      withPaymentDeadline({
        ...b,
        paymentDetails: buildPaymentDetails(b),
        qrisDetails: {
          merchantName: 'Lasdo Family Futsal',
          nmid: 'ID102026110015099',
          bookingCode: b.booking_code,
          amount: b.total_price,
          paymentStatus: b.payment_status,
          bookingStatus: b.booking_status,
        },
      })
    ),
    paymentDetails: buildPaymentDetails(booking),
    qrisDetails: {
      merchantName: 'Lasdo Family Futsal',
      nmid: 'ID102026110015099',
      bookingCode: booking.booking_code,
      amount: booking.total_price,
      paymentStatus: booking.payment_status,
      bookingStatus: booking.booking_status,
    },
  };
}

/**
 * Ambil Seluruh Pesanan untuk Portal Pengelola
 */
async function getAllBookings(filters = {}) {
  const { status, payment, search, date } = filters;

  const queries = [];

  if (status && BOOKING_STATUSES.includes(status)) {
    queries.push(sdk.Query.equal('booking_status', status));
  }
  if (payment && PAYMENT_STATUSES.includes(payment)) {
    queries.push(sdk.Query.equal('payment_status', payment));
  }
  if (date) {
    queries.push(sdk.Query.equal('date', date));
  }

  let bookings = await sweepExpiredBookings(
    await listAll(TABLES.bookings, queries)
  );

  if (search && search.trim()) {
    const term = search.trim();
    const needle = term.toLowerCase();
    bookings = bookings.filter((b) => {
      return (
        String(b.booking_code || '').toLowerCase().includes(needle) ||
        String(b.customer_name || '').toLowerCase().includes(needle) ||
        String(b.phone_number || '').toLowerCase().includes(needle) ||
        String(b.customer_email || '').toLowerCase().includes(needle)
      );
    });
  }

  // Urutkan: tanggal terbaru, lalu jam mulai terbesar, lalu id terbaru
  bookings.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.start_hour !== b.start_hour) return b.start_hour - a.start_hour;
    return a.id < b.id ? 1 : -1;
  });

  // Sertakan deadline kedaluwarsa pembayaran supaya pengelola bisa melihat
  // mana pesanan yang tinggal sedikit waktunya / sudah hangus otomatis.
  bookings = bookings.map(withPaymentDeadline);

  // Metrik ringkasan dihitung di atas seluruh booking
  const allBookings = await listAll(TABLES.bookings, []);
  const metrics = {
    totalBookings: allBookings.length,
    pendingCount: allBookings.filter((b) => b.booking_status === 'Menunggu Konfirmasi').length,
    confirmedCount: allBookings.filter((b) => b.booking_status === 'Dikonfirmasi').length,
    completedCount: allBookings.filter((b) => b.booking_status === 'Selesai').length,
    cancelledCount: allBookings.filter((b) => b.booking_status === 'Dibatalkan').length,
    unpaidCount: allBookings.filter(
      (b) => b.payment_status === 'Belum Bayar' && b.booking_status !== 'Dibatalkan'
    ).length,
    totalRevenue: allBookings
      .filter((b) => b.payment_status === 'Lunas' && b.booking_status !== 'Dibatalkan')
      .reduce((sum, b) => sum + (Number(b.total_price) || 0), 0),
  };

  return { bookings, metrics };
}

/**
 * Update Status Pemesanan atau Pembayaran oleh Pengelola
 */
async function updateBookingStatus(id, updateData) {
  let booking;
  try {
    booking = await tablesDB.getRow(DATABASE_ID, TABLES.bookings, id);
  } catch (err) {
    booking = null;
  }
  if (!booking) {
    const err = new Error(`Pesanan dengan ID ${id} tidak ditemukan.`);
    err.statusCode = 404;
    throw err;
  }

  const { booking_status, payment_status } = updateData;

  let newBookingStatus = booking.booking_status;
  let newPaymentStatus = booking.payment_status;

  if (booking_status) {
    if (!BOOKING_STATUSES.includes(booking_status)) {
      const err = new Error(`Status pemesanan "${booking_status}" tidak valid.`);
      err.statusCode = 400;
      throw err;
    }
    newBookingStatus = booking_status;
  }

  if (payment_status) {
    if (!PAYMENT_STATUSES.includes(payment_status)) {
      const err = new Error(`Status pembayaran "${payment_status}" tidak valid.`);
      err.statusCode = 400;
      throw err;
    }
    newPaymentStatus = payment_status;
  }

  const now = new Date().toISOString();
  const updated = await tablesDB.updateRow(DATABASE_ID, TABLES.bookings, id, {
    booking_status: newBookingStatus,
    payment_status: newPaymentStatus,
    updated_at: now,
  });

  return { ...updated, id: updated.$id };
}

// Pesanan terbaru untuk tampilan publik (nama & data pribadi disamarkan)
async function getRecentBookings(limit = 8) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 8, 1), 20);
  const rows = (
    await sweepExpiredBookings(
      await listAll(TABLES.bookings, [sdk.Query.notEqual('booking_status', 'Dibatalkan')])
    )
  ).filter((b) => b.booking_status !== 'Dibatalkan')
    .sort((a, b) => {
      if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    })
    .slice(0, safeLimit);

  return rows.map((row) => {
    const nameParts = String(row.customer_name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    let maskedName = 'Pelanggan';
    if (nameParts.length === 1) {
      maskedName = nameParts[0];
    } else if (nameParts.length > 1) {
      maskedName = `${nameParts[0]} ${nameParts[nameParts.length - 1].charAt(0)}.`;
    }
    return { ...row, customer_name: maskedName };
  });
}

module.exports = {
  createBooking,
  lookupBooking,
  getAllBookings,
  getRecentBookings,
  updateBookingStatus,
  isValidIndonesianPhone,
  isValidEmail,
};
