/**
 * Timeout pembayaran 10 menit.
 *
 * Pesanan berstatus "Belum Bayar" yang lewat 10 menit sejak dibuat dianggap
 * kedaluwarsa: slot jam-nya dilepas lagi supaya orang lain bisa booking,
 * dan baris ditandai "Dibatalkan". Kedaluwarsa dievaluasi malas (lazy) setiap
 * kali data dibaca/ditulis, jadi tidak butuh cron job.
 *
 * Deadline dihitung dari `payment_expires_at` kalau ada (untuk fleksibilitas
 * pengelola), jika tidak dari `created_at` + PAYMENT_TIMEOUT_MINUTES.
 */
const { tablesDB, DATABASE_ID, TABLES } = require('../db/tablesdb');
const {
  sendPaymentReminderEmail,
  sendPaymentExpiredEmail,
} = require('./emailService');

const PAYMENT_TIMEOUT_MINUTES = 10;
const PAYMENT_TIMEOUT_MS = PAYMENT_TIMEOUT_MINUTES * 60 * 1000;

/**
 * Kirim email reminder saat sisa waktu bayar sudah tinggal segini (default
 * 2 menit — "menit ke-8" dari batas 10 menit). Pengiriman malas: dipicu saat
 * data booking dibaca/ditulis, dijaga flag reminder_sent biar sekali kirim.
 */
const PAYMENT_REMINDER_BEFORE_MS =
  Number(process.env.PAYMENT_REMINDER_BEFORE_MS) > 0
    ? Number(process.env.PAYMENT_REMINDER_BEFORE_MS)
    : 2 * 60 * 1000;

/** Deadline pembayaran (epoch ms) untuk sebuah booking; null kalau tak bisa dihitung. */
function getPaymentDeadline(booking) {
  if (!booking) return null;
  if (booking.payment_expires_at) {
    const t = new Date(booking.payment_expires_at).getTime();
    if (!Number.isNaN(t)) return t;
  }
  if (booking.created_at) {
    const t = new Date(booking.created_at).getTime();
    if (!Number.isNaN(t)) return t + PAYMENT_TIMEOUT_MS;
  }
  return null;
}

/**
 * Pesanan kedaluwarsa = belum bayar dan sudah lewat deadline.
 * Cukup lihat status pembayaran (bukan status pemesanan): baris yang sudah
 * ditandai Dibatalkan karena kedaluwarsa tetap harus terbaca "kedaluwarsa"
 * oleh UI, bukan "dibatalkan" biasa.
 */
function isPaymentExpired(booking) {
  if (!booking) return false;
  if (booking.payment_status !== 'Belum Bayar') return false;
  const deadline = getPaymentDeadline(booking);
  if (!deadline) return false;
  return Date.now() >= deadline;
}

/** Sisakan waktu bayar (ms) — 0 kalau sudah kedaluwarsa / tak terhitung. */
function getRemainingPaymentMs(booking) {
  const deadline = getPaymentDeadline(booking);
  if (!deadline) return 0;
  return Math.max(0, deadline - Date.now());
}

/** Booking + info deadline agar frontend bisa pasang hitung mundur. */
function withPaymentDeadline(booking) {
  if (!booking) return booking;
  const deadline = getPaymentDeadline(booking);
  return {
    ...booking,
    payment_timeout_minutes: PAYMENT_TIMEOUT_MINUTES,
    payment_expires_at: deadline ? new Date(deadline).toISOString() : null,
    payment_expired: isPaymentExpired(booking),
  };
}

/**
 * Tandai booking kedaluwarsa menjadi "Dibatalkan" di DB supaya slot-nya bebas.
 * Idempoten: kalau tidak kedaluwarsa, tidak melakukan apa pun (return false).
 */
async function expireBookingIfNeeded(booking) {
  // Sudah dibatalkan (termasuk oleh sweep sebelumnya) — tak perlu tulis lagi.
  if (!booking || booking.booking_status === 'Dibatalkan') return false;
  if (booking.payment_status !== 'Belum Bayar') return false;
  if (!isPaymentExpired(booking)) return false;

  await tablesDB.updateRow(DATABASE_ID, TABLES.bookings, booking.id, {
    booking_status: 'Dibatalkan',
    expired_notified: true,
    updated_at: new Date().toISOString(),
  });
  booking.booking_status = 'Dibatalkan';
  booking.payment_expired = true;
  booking.expired_notified = true;

  // Kabar hangus ke pelanggan (kalau ada email) — gagal kirim tak boleh
  // membatalkan proses expiry slot.
  try {
    await sendPaymentExpiredEmail(booking);
  } catch (err) {
    console.warn('[Payment Expired Email Warning]', err.message);
  }
  return true;
}

/**
 * Kirim email reminder "sisa waktu bayar tinggal sedikit" untuk booking yang
 * masih hidup tapi mendekati hangus. Sekali kirim per booking (flag
 * reminder_sent). Return true kalau reminder baru terkirim.
 */
async function sendPaymentReminderIfNeeded(booking) {
  if (!booking) return false;
  if (booking.booking_status === 'Dibatalkan') return false;
  if (booking.payment_status !== 'Belum Bayar') return false;
  if (booking.reminder_sent === true) return false;
  const remaining = getRemainingPaymentMs(booking);
  if (remaining <= 0) return false; // sudah hangus, ditangani expireBookingIfNeeded
  if (remaining > PAYMENT_REMINDER_BEFORE_MS) return false;
  if (!booking.customer_email) return false;

  try {
    await tablesDB.updateRow(DATABASE_ID, TABLES.bookings, booking.id, {
      reminder_sent: true,
      updated_at: new Date().toISOString(),
    });
    booking.reminder_sent = true;
    await sendPaymentReminderEmail(booking, remaining);
    return true;
  } catch (err) {
    console.warn('[Payment Reminder Email Warning]', err.message);
    return false;
  }
}

/**
 * Sapu sekumpulan booking: yang kedaluwarsa ditandai "Dibatalkan" di DB, lalu
 * SEMUA baris dikembalikan (baris kedaluwarsa ikut supaya UI bisa menampilkan
 * label "Kedaluwarsa"). Pemanggil yang hanya butuh slot aktif memfilter
 * sendiri booking_status !== 'Dibatalkan'.
 */
async function sweepExpiredBookings(bookings) {
  for (const booking of bookings) {
    if (booking.payment_status === 'Belum Bayar') {
      const wasExpired = await expireBookingIfNeeded(booking);
      if (!wasExpired) {
        // Masih hidup tapi sisa waktu tinggal sedikit → kirim reminder sekali.
        await sendPaymentReminderIfNeeded(booking);
      }
    }
  }
  return bookings;
}

module.exports = {
  PAYMENT_TIMEOUT_MINUTES,
  PAYMENT_TIMEOUT_MS,
  PAYMENT_REMINDER_BEFORE_MS,
  getPaymentDeadline,
  isPaymentExpired,
  getRemainingPaymentMs,
  withPaymentDeadline,
  expireBookingIfNeeded,
  sendPaymentReminderIfNeeded,
  sweepExpiredBookings,
};