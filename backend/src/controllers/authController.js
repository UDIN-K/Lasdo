const jwt = require('jsonwebtoken');
const { issueOtp, verifyOtp } = require('../services/otpService');
const { upsertCustomerFromOAuth } = require('../services/oauthService');
const { sendOtpEmail } = require('../services/emailService');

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

module.exports = {
  handleRequestOtp,
  handleVerifyOtp,
  handleOAuthLogin,
};
