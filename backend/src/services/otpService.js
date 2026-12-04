const crypto = require('crypto');
const db = require('../db/database');

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_LIMIT = 3;
const OTP_RESEND_WINDOW_MINUTES = 15;

const OTP_PEPPER =
  process.env.OTP_PEPPER || 'lasdo_otp_pepper_2026_capstone_a26_cs150';

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function hashOtp(email, code) {
  return crypto
    .createHash('sha256')
    .update(`${email.trim().toLowerCase()}:${code}:${OTP_PEPPER}`)
    .digest('hex');
}

function nameFromEmail(email) {
  const prefix = String(email).split('@')[0] || 'Pelanggan';
  const cleaned = prefix.replace(/[._-]+/g, ' ').trim();
  return cleaned
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'Pelanggan';
}

function issueOtp(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    const err = new Error('Format email tidak valid.');
    err.statusCode = 400;
    throw err;
  }

  // Rate limit: maksimal OTP_RESEND_LIMIT permintaan dalam window 15 menit
  const recentCount = db
    .prepare(
      `SELECT COUNT(*) AS count FROM otp_codes
       WHERE email = ? AND datetime(created_at) >= datetime('now', 'localtime', ?)`
    )
    .get(email, `-${OTP_RESEND_WINDOW_MINUTES} minutes`).count;

  if (recentCount >= OTP_RESEND_LIMIT) {
    const err = new Error(
      `Terlalu banyak permintaan kode. Coba lagi dalam ${OTP_RESEND_WINDOW_MINUTES} menit.`
    );
    err.statusCode = 429;
    throw err;
  }

  // Kode 6 angka, crypto aman
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO otp_codes (email, code_hash, expires_at)
     VALUES (?, ?, ?)`
  ).run(email, hashOtp(email, code), expiresAt);

  return { email, code, expiresAt };
}

function verifyOtp(rawEmail, rawCode) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const code = String(rawCode || '').trim();

  if (!isValidEmail(email)) {
    const err = new Error('Format email tidak valid.');
    err.statusCode = 400;
    throw err;
  }
  if (!/^\d{6}$/.test(code)) {
    const err = new Error('Kode OTP harus 6 angka.');
    err.statusCode = 400;
    throw err;
  }

  const otp = db
    .prepare(
      `SELECT * FROM otp_codes
       WHERE email = ? AND consumed = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(email);

  if (!otp) {
    const err = new Error('Kode OTP tidak ditemukan. Silakan minta kode baru.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date(otp.expires_at).getTime() < Date.now()) {
    const err = new Error('Kode OTP sudah kedaluwarsa. Silakan minta kode baru.');
    err.statusCode = 400;
    throw err;
  }

  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    const err = new Error('Terlalu banyak percobaan salah. Silakan minta kode baru.');
    err.statusCode = 429;
    throw err;
  }

  const expected = Buffer.from(otp.code_hash, 'hex');
  const actual = Buffer.from(hashOtp(email, code), 'hex');

  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otp.id);
    const err = new Error('Kode OTP salah.');
    err.statusCode = 400;
    throw err;
  }

  db.prepare('UPDATE otp_codes SET consumed = 1 WHERE id = ?').run(otp.id);

  // Buat/perbarui akun pelanggan (upsert)
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM customers WHERE email = ?').get(email);
  if (existing) {
    db.prepare('UPDATE customers SET last_login_at = ? WHERE email = ?').run(now, email);
    return existing;
  }

  const info = db
    .prepare(
      `INSERT INTO customers (email, name, created_at, last_login_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(email, nameFromEmail(email), now, now);

  return db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid);
}

module.exports = {
  issueOtp,
  verifyOtp,
  OTP_TTL_MINUTES,
  OTP_RESEND_LIMIT,
  OTP_RESEND_WINDOW_MINUTES,
};
