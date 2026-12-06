import axios from 'axios';

const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') ||
  'https://api-lasdo.appwrite.network/api';

// Instance axios tunggal untuk semua networking call front-end.
const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

function getAuthHeader() {
  const token = localStorage.getItem('lasdo_admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function getCustomerAuthHeader() {
  const token = localStorage.getItem('lasdo_customer_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Normalkan error axios jadi pesan yang jelas untuk UI (status &
// conflictDetails dipertahankan supaya alur bentrok jadwal tetap jalan).
function normalizeError(err, fallbackMessage) {
  if (err?.response) {
    const data = err.response.data;
    const message =
      (data && data.message) ||
      `Terjadi kesalahan (HTTP ${err.response.status}). Coba lagi beberapa saat.`;
    const error = new Error(message || fallbackMessage);
    error.status = err.response.status;
    error.conflictDetails = data && data.conflictDetails;
    return error;
  }
  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT') {
    return new Error('Koneksi timeout. Periksa jaringan kamu dan coba lagi.');
  }
  return new Error(
    fallbackMessage || 'Jaringan bermasalah. Periksa koneksi internet kamu.'
  );
}

async function request(config, fallbackMessage) {
  try {
    const res = await api(config);
    return res.data;
  } catch (err) {
    throw normalizeError(err, fallbackMessage);
  }
}

export async function fetchSchedule(date) {
  const data = await request(
    { method: 'get', url: '/schedules', params: { date } },
    'Gagal memuat jadwal.'
  );
  return data.data;
}

export async function createBooking(payload) {
  return request(
    { method: 'post', url: '/bookings', data: payload },
    'Gagal membuat pesanan.'
  );
}

export async function requestOtp(email) {
  const data = await request(
    { method: 'post', url: '/auth/otp', data: { email } },
    'Gagal mengirim kode verifikasi.'
  );
  return data.data;
}

export async function verifyOtp(email, code) {
  const data = await request(
    { method: 'post', url: '/auth/verify', data: { email, code } },
    'Kode verifikasi salah.'
  );
  return data.data;
}

// Tukar JWT Appwrite (hasil login Google/Discord) jadi token pelanggan Lasdo.
export async function loginWithOAuth(jwt) {
  const data = await request(
    { method: 'post', url: '/auth/oauth', data: { jwt } },
    'Gagal menyelesaikan login.'
  );
  return data.data;
}

// Ambil profil pelanggan terbaru dari database.
export async function fetchProfile() {
  const data = await request(
    { method: 'get', url: '/auth/me', headers: getCustomerAuthHeader() },
    'Gagal memuat profil.'
  );
  return data.data.customer;
}

// Simpan perubahan nama tampilan & nomor telepon.
export async function updateProfile({ name, phone }) {
  const data = await request(
    {
      method: 'put',
      url: '/auth/profile',
      data: { name, phone },
      headers: getCustomerAuthHeader(),
    },
    'Gagal memperbarui profil.'
  );
  return data.data.customer;
}

export async function fetchRecentBookings(limit = 8) {
  const data = await request(
    {
      method: 'get',
      url: '/bookings/recent',
      params: { limit },
    },
    'Gagal memuat pesanan terbaru.'
  );
  return data.data.bookings;
}

export async function lookupBooking(query) {
  const data = await request(
    { method: 'get', url: '/bookings/lookup', params: { q: query } },
    'Pesanan tidak ditemukan.'
  );
  return data.data;
}

export async function adminLogin(username, password) {
  const data = await request(
    { method: 'post', url: '/admin/login', data: { username, password } },
    'Login gagal.'
  );
  return data.data;
}

export async function fetchAdminBookings(filters = {}) {
  const params = {};
  if (filters.status) params.status = filters.status;
  if (filters.payment) params.payment = filters.payment;
  if (filters.search) params.search = filters.search;
  if (filters.date) params.date = filters.date;

  const data = await request(
    { method: 'get', url: '/admin/bookings', params, headers: getAuthHeader() },
    'Gagal mengambil data pesanan.'
  );
  return data.data;
}

export async function updateAdminBookingStatus(id, updateData) {
  const data = await request(
    {
      method: 'patch',
      url: `/admin/bookings/${id}`,
      data: updateData,
      headers: getAuthHeader(),
    },
    'Gagal memperbarui status.'
  );
  return data.data;
}

export async function fetchPricing() {
  const data = await request(
    { method: 'get', url: '/admin/pricing', headers: getAuthHeader() },
    'Gagal mengambil master tarif.'
  );
  return data.data;
}

export async function updatePricing(pricingData) {
  const data = await request(
    {
      method: 'put',
      url: '/admin/pricing',
      data: pricingData,
      headers: getAuthHeader(),
    },
    'Gagal memperbarui tarif.'
  );
  return data.data;
}

export async function fetchCrowdPrediction(date, hour = null) {
  const params = { date };
  if (hour !== null && hour !== undefined) {
    params.hour = hour;
  }
  const data = await request(
    {
      method: 'get',
      url: '/admin/crowd-prediction',
      params,
      headers: getAuthHeader(),
    },
    'Gagal memuat prediksi keramaian.'
  );
  return data.data;
}

export async function classifyIntent(text) {
  const data = await request(
    {
      method: 'post',
      url: '/admin/classify-intent',
      data: { text },
      headers: getAuthHeader(),
    },
    'Gagal mengklasifikasikan pesan.'
  );
  return data.data;
}

export async function fetchAnalytics() {
  const data = await request(
    { method: 'get', url: '/admin/analytics', headers: getAuthHeader() },
    'Gagal memuat analitik.'
  );
  return data.data;
}

export async function sendChatMessage(message) {
  const data = await request(
    { method: 'post', url: '/chatbot', data: { message } },
    'Gagal mengirim pesan.'
  );
  return data.data;
}