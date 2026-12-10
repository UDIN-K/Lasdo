// Smoke test end-to-end: server express in-process, request asli via http, lalu exit.
const path = require('path');
const base = path.join(__dirname, '..', 'src');
const express = require('express');
const http = require('http');
const app = express();
app.use(express.json());
app.use('/api', require(path.join(base, 'routes')));
app.use(require(path.join(base, 'middlewares/errorHandler')).errorHandler || ((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ success: false, message: err.message, details: err.details });
}));

const server = app.listen(5099, '127.0.0.1', async () => {
  let pass = 0; let fail = 0;
  const req = (method, p, body, headers) => new Promise((resolve) => {
    const r = http.request({ host: '127.0.0.1', port: 5099, path: p, method, headers: body ? { 'Content-Type': 'application/json', ...headers } : headers }, (res) => {
      let d = '';
      res.on('data', (c) => { d += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    if (body) r.write(JSON.stringify(body));
    r.end();
  });
  const check = (name, cond, extra) => {
    if (cond) { pass += 1; console.log('  ok  ' + name); }
    else { fail += 1; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); }
  };

  // 1. booking invalid -> 422 + details FE-friendly
  let r = await req('POST', '/api/bookings', { customer_name: 'A', phone_number: '1', date: 'x', start_hour: 99, service_type: 'nope', payment_method: 'nope' });
  check('POST /api/bookings invalid -> 422', r.status === 422, `status ${r.status}`);
  let j = {};
  try { j = JSON.parse(r.body); } catch (e) {}
  check('422 punya details[{field,message}]', Array.isArray(j.details) && j.details.some((d) => d.field === 'customer_name'), r.body.slice(0, 120));

  // 2. booking valid tapi slot sudah terisi (2026-12-05 jam 06 sudah ada booking) -> TIDAK 422 (validasi lolos ke service)
  r = await req('POST', '/api/bookings', { customer_name: 'Tes Joi', phone_number: '08120000000', date: '2026-12-05', start_hour: 6, duration: 4, service_type: 'futsal', payment_method: 'QRIS' });
  check('POST body valid lolos validasi (bukan 422)', r.status !== 422, `status ${r.status} ${r.body.slice(0, 140)}`);

  // 3. chatbot kosong -> 422
  r = await req('POST', '/api/chatbot', { message: '   ' });
  check('POST /api/chatbot kosong -> 422', r.status === 422, `status ${r.status}`);

  // 4. otp email ngawur -> 422
  r = await req('POST', '/api/auth/otp', { email: 'bukan-email' });
  check('POST /api/auth/otp invalid -> 422', r.status === 422, `status ${r.status}`);

  // 5. lookup q pendek -> 422
  r = await req('GET', '/api/bookings/lookup?q=ab');
  check('GET /api/bookings/lookup q<3 -> 422', r.status === 422, `status ${r.status}`);

  // 6. admin patch tanpa auth -> 401 (middleware auth jalan sebelum/valid)
  r = await req('PATCH', '/api/admin/bookings/whatever', { booking_status: 'Ngawur' });
  check('PATCH admin tanpa token -> 401/403 (auth dulu)', r.status === 401 || r.status === 403, `status ${r.status}`);

  console.log(`\n${pass} lolos, ${fail} gagal`);
  process.exitCode = fail === 0 ? 0 : 1;
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  server.close();
});