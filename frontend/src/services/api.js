const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') ||
  'https://api-lasdo.appwrite.network/api';

function getAuthHeader() {
  const token = localStorage.getItem('lasdo_admin_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Tahan respons non-JSON / body kosong (mis. 500 dari proxy) supaya UI
// menampilkan pesan yang jelas, bukan "JSON.parse: unexpected character".
async function parseResponse(res, fallbackMessage) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      (data && data.message) ||
      `Terjadi kesalahan (HTTP ${res.status}). Coba lagi beberapa saat.`;
    const error = new Error(message || fallbackMessage);
    error.status = res.status;
    error.conflictDetails = data && data.conflictDetails;
    throw error;
  }
  return data;
}

export async function fetchSchedule(date) {
  const res = await fetch(`${API_BASE}/schedules?date=${encodeURIComponent(date)}`);
  const data = await parseResponse(res, 'Gagal memuat jadwal.');
  return data.data;
}

export async function createBooking(payload) {
  const res = await fetch(`${API_BASE}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseResponse(res, 'Gagal membuat pesanan.');
  return data;
}

export async function requestOtp(email) {
  const res = await fetch(`${API_BASE}/auth/otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await parseResponse(res, 'Gagal mengirim kode verifikasi.');
  return data.data;
}

export async function verifyOtp(email, code) {
  const res = await fetch(`${API_BASE}/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code }),
  });
  const data = await parseResponse(res, 'Kode verifikasi salah.');
  return data.data;
}

// Tukar JWT Appwrite (hasil login Google/Discord) jadi token pelanggan Lasdo.
export async function loginWithOAuth(jwt) {
  const res = await fetch(`${API_BASE}/auth/oauth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jwt }),
  });
  const data = await parseResponse(res, 'Gagal menyelesaikan login.');
  return data.data;
}

function getCustomerAuthHeader() {
  const token = localStorage.getItem('lasdo_customer_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// Ambil profil pelanggan terbaru dari database.
export async function fetchProfile() {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: getCustomerAuthHeader(),
  });
  const data = await parseResponse(res, 'Gagal memuat profil.');
  return data.data.customer;
}

// Simpan perubahan nama tampilan & nomor telepon.
export async function updateProfile({ name, phone }) {
  const res = await fetch(`${API_BASE}/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getCustomerAuthHeader() },
    body: JSON.stringify({ name, phone }),
  });
  const data = await parseResponse(res, 'Gagal memperbarui profil.');
  return data.data.customer;
}

export async function fetchRecentBookings(limit = 8) {
  const res = await fetch(`${API_BASE}/bookings/recent?limit=${limit}`);
  const data = await parseResponse(res, 'Gagal memuat pesanan terbaru.');
  return data.data.bookings;
}

export async function lookupBooking(query) {
  const res = await fetch(`${API_BASE}/bookings/lookup?q=${encodeURIComponent(query)}`);
  const data = await parseResponse(res, 'Pesanan tidak ditemukan.');
  return data.data;
}

export async function adminLogin(username, password) {
  const res = await fetch(`${API_BASE}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await parseResponse(res, 'Login gagal.');
  return data.data;
}

export async function fetchAdminBookings(filters = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.append('status', filters.status);
  if (filters.payment) params.append('payment', filters.payment);
  if (filters.search) params.append('search', filters.search);
  if (filters.date) params.append('date', filters.date);

  const res = await fetch(`${API_BASE}/admin/bookings?${params.toString()}`, {
    headers: getAuthHeader(),
  });
  const data = await parseResponse(res, 'Gagal mengambil data pesanan.');
  return data.data;
}

export async function updateAdminBookingStatus(id, updateData) {
  const res = await fetch(`${API_BASE}/admin/bookings/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
    },
    body: JSON.stringify(updateData),
  });
  const data = await parseResponse(res, 'Gagal memperbarui status.');
  return data.data;
}

export async function fetchPricing() {
  const res = await fetch(`${API_BASE}/admin/pricing`, {
    headers: getAuthHeader(),
  });
  const data = await parseResponse(res, 'Gagal mengambil master tarif.');
  return data.data;
}

export async function updatePricing(pricingData) {
  const res = await fetch(`${API_BASE}/admin/pricing`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
    },
    body: JSON.stringify(pricingData),
  });
  const data = await parseResponse(res, 'Gagal memperbarui tarif.');
  return data.data;
}

export async function fetchCrowdPrediction(date, hour = null) {
  let url = `${API_BASE}/admin/crowd-prediction?date=${encodeURIComponent(date)}`;
  if (hour !== null && hour !== undefined) {
    url += `&hour=${encodeURIComponent(hour)}`;
  }
  const res = await fetch(url, {
    headers: getAuthHeader(),
  });
  const data = await parseResponse(res, 'Gagal memuat prediksi keramaian.');
  return data.data;
}

export async function classifyIntent(text) {
  const res = await fetch(`${API_BASE}/admin/classify-intent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
    },
    body: JSON.stringify({ text }),
  });
  const data = await parseResponse(res, 'Gagal mengklasifikasikan pesan.');
  return data.data;
}

export async function fetchAnalytics() {
  const res = await fetch(`${API_BASE}/admin/analytics`, {
    headers: getAuthHeader(),
  });
  const data = await parseResponse(res, 'Gagal memuat analitik.');
  return data.data;
}

export async function sendChatMessage(message) {
  const res = await fetch(`${API_BASE}/chatbot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  const data = await parseResponse(res, 'Gagal mengirim pesan.');
  return data.data;
}
