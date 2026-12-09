const Joi = require('joi');

/**
 * Skema validasi request (Joi 17) untuk endpoint publik Backend Lasdo.
 * Konvensi:
 * - Nama field mengikuti kontrak API FE↔BE yang sama (docs/API_CONTRACT.md).
 * - Tampering dasar (unknown key) dibuang otomatis oleh middleware validate.
 * - Kepatuhan booking: string tanggal iOS `YYYY-MM-DD`, jam dalam format 24 jam.
 */

const PHONE_RE = /^0\d{7,14}$/;

const createBookingSchema = Joi.object({
  customer_name: Joi.string().trim().min(2).max(60).required()
    .messages({
      'string.min': 'Nama minimal 2 karakter.',
      'string.max': 'Nama maksimal 60 karakter.',
      'any.required': 'Nama wajib diisi.',
    }),
  phone_number: Joi.string().trim().pattern(PHONE_RE).required().messages({
    'string.pattern.base': 'Nomor telepon harus berupa nomor Indonesia yang diawali 0 (8–15 angka).',
    'any.required': 'Nomor telepon wajib diisi.',
  }),
  customer_email: Joi.string().trim().email().max(120).allow('').optional(),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({
    'string.pattern.base': 'Tanggal booking harus berformat YYYY-MM-DD.',
    'any.required': 'Tanggal booking wajib diisi.',
  }),
  start_hour: Joi.number().integer().min(0).max(23).required().messages({
    'number.base': 'Jam mulai harus berupa bilangan.',
    'number.integer': 'Jam mulai harus berupa bilangan bulat.',
    'number.min': 'Jam mulai minimal 0.',
    'number.max': 'Jam mulai maksimal 23.',
    'any.required': 'Jam mulai wajib diisi.',
  }),
  duration: Joi.number().integer().min(1).max(24).default(1).messages({
    'number.integer': 'Durasi harus bilangan bulat jam.',
    'number.min': 'Durasi minimal 1 jam.',
    'number.max': 'Durasi maksimal 24 jam.',
  }),
  service_type: Joi.string().valid('futsal', 'serbaguna').required()
    .messages({
      'any.only': 'Jenis layanan harus futsal atau serbaguna.',
      'any.required': 'Jenis layanan wajib dipilih.',
    }),
  payment_method: Joi.string().valid('QRIS', 'Transfer Bank').required()
    .messages({
      'any.only': 'Metode pembayaran harus QRIS atau Transfer Bank.',
      'any.required': 'Metode pembayaran wajib dipilih.',
    }),
  event_notes: Joi.string().trim().max(500).allow('').optional(),
});

const lookupBookingSchema = Joi.object({
  q: Joi.string().trim().min(3).max(32).required().messages({
    'any.required': 'Kode booking atau nomor HP wajib diisi.',
    'string.min': 'Masukkan minimal 3 karakter.',
    'string.max': 'Maksimal 32 karakter.',
  }),
});

const requestOtpSchema = Joi.object({
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Format email tidak valid.',
  }),
});

const verifyOtpSchema = Joi.object({
  email: Joi.string().trim().email().required(),
  code: Joi.string().trim().pattern(/^\d{4,8}$/).required()
    .messages({
      'string.pattern.base': 'Kode OTP harus berupa 4–8 angka.',
      'any.required': 'Kode OTP wajib diisi.',
    }),
});

const oauthLoginSchema = Joi.object({
  jwt: Joi.string().trim().min(10).max(4096).required().messages({
    'string.empty': 'Token JWT Appwrite OAuth2 wajib dikirim.',
  }),
});

const updateProfileSchema = Joi.object({
  name: Joi.string().trim().min(1).max(50).optional().messages({
    'string.min': 'Nama tampilan harus 1–50 karakter.',
    'string.max': 'Nama tampilan harus 1–50 karakter.',
  }),
  phone: Joi.string().trim().pattern(/^[0-9+\-()\s]{8,20}$/).optional().messages({
    'string.pattern.base': 'Nomor telepon tidak valid (8–20 karakter).',
  }),
}).or('name', 'phone');

const chatbotSchema = Joi.object({
  message: Joi.string().trim().min(1).max(1000).required().messages({
    'any.required': 'Pesan chatbot tidak boleh kosong.',
    'string.empty': 'Pesan chatbot tidak boleh kosong.',
    'string.max': 'Pesan terlalu panjang (maksimal 1000 karakter).',
  }),
});

const adminBookingStatusSchema = Joi.object({
  booking_status: Joi.string().valid(
    'Menunggu Pembayaran',
    'Terjadwal',
    'Selesai',
    'Dibatalkan',
    'Dibatalkan Sistem'
  ).required()
    .messages({
      'any.only': 'Status booking tidak dikenali.',
      'any.required': 'Status booking wajib diisi.',
    }),
  payment_status: Joi.string().valid('Belum Bayar', 'Lunas', 'Dikembalikan').optional(),
});

const adminLoginSchema = Joi.object({
  username: Joi.string().trim().min(3).max(50).required().messages({
    'any.required': 'Username wajib diisi.',
    'string.min': 'Username minimal 3 karakter.',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'any.required': 'Password wajib diisi.',
    'string.min': 'Password minimal 6 karakter.',
  }),
});

const updatePricingSchema = Joi.object({
  futsal_day: Joi.number().integer().min(0).required().messages({
    'any.required': 'Harga futsal siang wajib diisi.',
    'number.min': 'Harga tidak boleh negatif.',
  }),
  futsal_night_weekend: Joi.number().integer().min(0).required().messages({
    'any.required': 'Harga futsal malam/weekend wajib diisi.',
    'number.min': 'Harga tidak boleh negatif.',
  }),
  serbaguna: Joi.number().integer().min(0).required().messages({
    'any.required': 'Harga serbaguna wajib diisi.',
    'number.min': 'Harga tidak boleh negatif.',
  }),
});

module.exports = {
  adminLoginSchema,
  updatePricingSchema,
  createBookingSchema,
  lookupBookingSchema,
  requestOtpSchema,
  verifyOtpSchema,
  oauthLoginSchema,
  updateProfileSchema,
  chatbotSchema,
  adminBookingStatusSchema,
};