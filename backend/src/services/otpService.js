const crypto = require('crypto');
const { tablesDB, sdk, DATABASE_ID, TABLES, listAll } = require('../db/tablesdb');

const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_LIMIT = 3;
const OTP_RESEND_WINDOW_MINUTES = 15;

// Pepper wajib dari environment (tidak ada nilai default di kode).
// Set di Appwrite Console -> Functions -> lasdo-backend -> Settings -> Variables.
const OTP_PEPPER = process.env.OTP_PEPPER;

function requirePepper() {
  if (!OTP_PEPPER) {
    const err = new Error(
      'OTP_PEPPER belum dikonfigurasi pada environment function.'
    );
    err.statusCode = 500;
    throw err;
  }
}

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function hashOtp(email, code) {
  requirePepper();
  return crypto
    .createHash('sha256')
    .update(`${email.trim().toLowerCase()}:${code}:${OTP_PEPPER}`)
    .digest('hex');
}

function nameFromEmail(email) {
  // Default untuk login email: huruf pertama dari nama email (mis. "safrisam.id09@..." -> "S").
  // Login via OAuth (Google/Discord/GitHub) memakai nama dari aplikasi OAuth
  // (disetel di oauthService.upsertCustomerFromOAuth), bukan fallback ini.
  const prefix = String(email).split('@')[0] || '';
  const first = prefix.trim().charAt(0).toUpperCase();
  return first || 'Pelanggan';
}

function normalize(row) {
  const out = { ...row, id: row.$id };
  delete out.$id;
  return out;
}

async function issueOtp(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    const err = new Error('Format email tidak valid.');
    err.statusCode = 400;
    throw err;
  }
  requirePepper();

  // Rate limit: maksimal OTP_RESEND_LIMIT permintaan dalam window 15 menit
  const windowStart = new Date(
    Date.now() - OTP_RESEND_WINDOW_MINUTES * 60 * 1000
  ).toISOString();
  const recent = await tablesDB.listRows(DATABASE_ID, TABLES.otpCodes, [
    sdk.Query.equal('email', email),
    sdk.Query.greaterThan('created_at', windowStart),
    sdk.Query.limit(1),
  ]);
  if ((recent.total || 0) >= OTP_RESEND_LIMIT) {
    const err = new Error(
      `Terlalu banyak permintaan kode. Coba lagi dalam ${OTP_RESEND_WINDOW_MINUTES} menit.`
    );
    err.statusCode = 429;
    throw err;
  }

  // Bersihkan sisa OTP kedaluwarsa milik email ini (tidak ada gunanya,
  // langsung hancurkan agar tabel otp_codes tetap kecil).
  const stale = await tablesDB.listRows(DATABASE_ID, TABLES.otpCodes, [
    sdk.Query.equal('email', email),
    sdk.Query.lessThan('expires_at', new Date().toISOString()),
  ]);
  for (const row of stale.rows || []) {
    await tablesDB.deleteRow(DATABASE_ID, TABLES.otpCodes, row.$id).catch(() => {});
  }

  // Kode 6 angka, crypto aman
  const code = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();
  const now = new Date().toISOString();

  await tablesDB.createRow(DATABASE_ID, TABLES.otpCodes, sdk.ID.unique(), {
    email,
    code_hash: hashOtp(email, code),
    expires_at: expiresAt,
    attempts: 0,
    consumed: 0,
    created_at: now,
  });

  return { email, code, expiresAt };
}

async function verifyOtp(rawEmail, rawCode) {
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
  requirePepper();

  // OTP terbaru yang belum dikonsumsi
  const candidates = await listAll(TABLES.otpCodes, [
    sdk.Query.equal('email', email),
    sdk.Query.equal('consumed', 0),
  ]);
  candidates.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const otp = candidates[0];

  if (!otp) {
    const err = new Error('Kode OTP tidak ditemukan. Silakan minta kode baru.');
    err.statusCode = 400;
    throw err;
  }

  if (new Date(otp.expires_at).getTime() < Date.now()) {
    // Kedaluwarsa: hancurkan juga agar row OTP mati tidak menumpuk di DB.
    await tablesDB.deleteRow(DATABASE_ID, TABLES.otpCodes, otp.id);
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
    await tablesDB.updateRow(DATABASE_ID, TABLES.otpCodes, otp.id, {
      attempts: otp.attempts + 1,
    });
    const err = new Error('Kode OTP salah.');
    err.statusCode = 400;
    throw err;
  }

  // OTP hanya boleh dipakai sekali. Hapus row segera agar tabel tidak
  // menumpuk dan kode lama tidak bisa dipakai ulang.
  await tablesDB.deleteRow(DATABASE_ID, TABLES.otpCodes, otp.id);

  // Buat/perbarui akun pelanggan (upsert)
  const now = new Date().toISOString();
  const existingRows = await tablesDB.listRows(DATABASE_ID, TABLES.customers, [
    sdk.Query.equal('email', email),
    sdk.Query.limit(1),
  ]);
  if (existingRows.rows && existingRows.rows.length > 0) {
    const existing = existingRows.rows[0];
    await tablesDB.updateRow(DATABASE_ID, TABLES.customers, existing.$id, {
      last_login_at: now,
    });
    return normalize(existing);
  }

  const created = await tablesDB.createRow(DATABASE_ID, TABLES.customers, sdk.ID.unique(), {
    email,
    name: nameFromEmail(email),
    phone: '',
    created_at: now,
    last_login_at: now,
  });
  return normalize(created);
}

module.exports = {
  issueOtp,
  verifyOtp,
  OTP_TTL_MINUTES,
  OTP_RESEND_LIMIT,
  OTP_RESEND_WINDOW_MINUTES,
};