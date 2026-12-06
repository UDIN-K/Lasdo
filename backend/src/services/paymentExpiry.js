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

const PAYMENT_TIMEOUT_MINUTES = 10;
const PAYMENT_TIMEOUT_MS = PAYMENT_TIMEOUT_MINUTES * 60 * 1000;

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
    updated_at: new Date().toISOString(),
  });
  booking.booking_status = 'Dibatalkan';
  booking.payment_expired = true;
  return true;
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
      await expireBookingIfNeeded(booking);
    }
  }
  return bookings;
}

module.exports = {
  PAYMENT_TIMEOUT_MINUTES,
  PAYMENT_TIMEOUT_MS,
  getPaymentDeadline,
  isPaymentExpired,
  getRemainingPaymentMs,
  withPaymentDeadline,
  expireBookingIfNeeded,
  sweepExpiredBookings,
};