const jwt = require('jsonwebtoken');
const { issueOtp, verifyOtp } = require('../services/otpService');
const { upsertCustomerFromOAuth } = require('../services/oauthService');
const { sendOtpEmail } = require('../services/emailService');
const { tablesDB, DATABASE_ID, TABLES } = require('../db/tablesdb');

const JWT_SECRET = process.env.JWT_SECRET || 'lasdo_family_futsal_secret_key_2026_capstone_a26_cs150';
const CUSTOMER_TOKEN_TTL = '7d';

async function handleRequestOtp(req, res, next) {
  try {
    const { email } = req.body;

    const { code } = await issueOtp(email);
    const emailResult = await sendOtpEmail(email, code);
    const emailActuallySent = emailResult.status === 'sent_resend' || emailResult.status === 'sent_smtp';

    res.json({
      success: true,
      message: emailActuallySent
        ? 'Kode verifikasi sudah dikirim ke email kamu. Cek inbox atau spam.'
        : 'Kode verifikasi dibuat, tapi email belum terkirim. Hubungi pengelola jika tidak muncul.',
      data: {
        email,
        emailDelivery: emailResult.status,
        expiresInMinutes: 10,
        // Kode hanya dibuka saat email TIDAK benar-benar terkirim (mode dev/preview)
        // supaya alur tetap bisa diuji tanpa API key email.
        devCode: emailActuallySent ? undefined : code,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function handleVerifyOtp(req, res, next) {
  try {
    const { email, code } = req.body;
    const customer = await verifyOtp(email, code);

    const token = jwt.sign(
      { sub: customer.id, email: customer.email, role: 'customer' },
      JWT_SECRET,
      { expiresIn: CUSTOMER_TOKEN_TTL }
    );

    res.json({
      success: true,
      message: 'Verifikasi berhasil. Kamu sudah masuk!',
      data: {
        token,
        customer: {
          id: customer.id,
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

// Login Google/Discord: frontend mengirim JWT Appwrite hasil sesi OAuth2.
async function handleOAuthLogin(req, res, next) {
  try {
    const oauthJwt = String((req.body && req.body.jwt) || '').trim();
    if (!oauthJwt) {
      const err = new Error('Token login OAuth tidak ditemukan.');
      err.statusCode = 400;
      throw err;
    }

    const customer = await upsertCustomerFromOAuth(oauthJwt);

    const token = jwt.sign(
      { sub: customer.id, email: customer.email, role: 'customer' },
      JWT_SECRET,
      { expiresIn: CUSTOMER_TOKEN_TTL }
    );

    res.json({
      success: true,
      message: 'Masuk berhasil. Selamat datang di lasdofutsal!',
      data: {
        token,
        customer: {
          id: customer.id,
          email: customer.email,
          name: customer.name,
          phone: customer.phone,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

function publicCustomer(row) {
  return {
    id: row.$id,
    email: row.email,
    name: row.name,
    phone: row.phone || '',
  };
}

function notFoundError() {
  const err = new Error('Akun pelanggan tidak ditemukan.');
  err.statusCode = 404;
  return err;
}

// GET /auth/me — profil terbaru pelanggan dari database.
async function handleGetProfile(req, res, next) {
  try {
    const customerId = req.customer.sub;
    const row = await tablesDB.getRow(DATABASE_ID, TABLES.customers, customerId);
    res.json({ success: true, data: { customer: publicCustomer(row) } });
  } catch (error) {
    if (error && (error.code === 404 || error.type === 'document_not_found')) {
      return next(notFoundError());
    }
    next(error);
  }
}

// PUT /auth/profile — ubah nama tampilan & nomor telepon pelanggan.
async function handleUpdateProfile(req, res, next) {
  try {
    const name = String((req.body && req.body.name) || '')
      .trim()
      .replace(/\s+/g, ' ');
    const phone = String((req.body && req.body.phone) || '').trim();

    if (name.length < 1 || name.length > 50) {
      const err = new Error('Nama tampilan harus 1–50 karakter.');
      err.statusCode = 400;
      throw err;
    }
    if (phone && !/^[0-9+\-\s()]{8,20}$/.test(phone)) {
      const err = new Error('Nomor telepon tidak valid (8–20 angka).');
      err.statusCode = 400;
      throw err;
    }

    const customerId = req.customer.sub;
    const row = await tablesDB.getRow(DATABASE_ID, TABLES.customers, customerId);
    if (!row || !row.$id) throw notFoundError();

    const updated = await tablesDB.updateRow(DATABASE_ID, TABLES.customers, row.$id, {
      name: name || row.name,
      phone,
    });

    res.json({
      success: true,
      message: 'Profil berhasil diperbarui.',
      data: { customer: publicCustomer(updated) },
    });
  } catch (error) {
    if (error && (error.code === 404 || error.type === 'document_not_found')) {
      return next(notFoundError());
    }
    next(error);
  }
}

module.exports = {
  handleRequestOtp,
  handleVerifyOtp,
  handleOAuthLogin,
  handleGetProfile,
  handleUpdateProfile,
};
