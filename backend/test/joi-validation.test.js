// Uji middleware validate + schema Joi (tanpa server) — jalan: node test/joi-validation.test.js
const path = require('path');
const base = path.join(__dirname, '..', 'src');
const schemas = require(path.join(base, 'schemas'));
const { validate } = require(path.join(base, 'middlewares/validate'));

let pass = 0;
let fail = 0;
function check(name, cond, extra) {
  if (cond) {
    pass += 1;
    console.log(`  ok  ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${extra ? ' — ' + extra : ''}`);
  }
}

function mkReq(body) {
  return { body, query: undefined, params: undefined };
}
function mkRes() {
  return { status() { return this; }, json() { return this; } };
}

console.log('T1 schema convert + stripUnknown (level skema)');
const t1 = schemas.createBookingSchema.validate(
  { customer_name: ' Tes Joi ', phone_number: '08120000000', date: '2026-12-20', start_hour: '10', duration: '4', service_type: 'futsal', payment_method: 'QRIS', junk: 'x' },
  { abortEarly: false, stripUnknown: true, convert: true }
);
check('start_hour terkonversi ke number', t1.value.start_hour === 10);
check('nama ter-trim', t1.value.customer_name === 'Tes Joi');
check('junk dibuang', t1.value.junk === undefined);

console.log('T2 middleware body valid -> next() tanpa err, body dibersihkan');
const mw = validate({ body: schemas.createBookingSchema });
const req2 = mkReq({ customer_name: ' Tes ', phone_number: '08120000000', date: '2026-12-20', start_hour: '10', duration: '2', service_type: 'futsal', payment_method: 'QRIS', junk: 'x' });
let nextErr2 = 'sentinel';
mw(req2, mkRes(), (err) => { nextErr2 = err; });
check('tidak ada err saat valid', nextErr2 === undefined, String(nextErr2));
check('body start_hour jadi number', req2.body.start_hour === 10, JSON.stringify(req2.body.start_hour));
check('body junk dibuang', req2.body.junk === undefined);
check('duration jadi number 2', req2.body.duration === 2, JSON.stringify(req2.body.duration));

console.log('T3 middleware body invalid -> next(422 + details)');
const req3 = mkReq({ customer_name: 'A', phone_number: '12345', date: 'salah', start_hour: 99, service_type: 'bad', payment_method: 'bad' });
let err3 = null;
mw(req3, mkRes(), (err) => { err3 = err; });
check('statusCode 422', err3 && err3.statusCode === 422);
check('details array field+message', err3 && Array.isArray(err3.details) && err3.details.length >= 5 && 'field' in err3.details[0] && 'message' in err3.details[0]);
check('pesan error Bahasa Indonesia', err3 && /minimal|wajib|harus|maksimal/i.test(err3.details[0].message));

console.log('T4 middleware query lookup');
const mwLookup = validate({ query: schemas.lookupBookingSchema });
const req4 = mkReq(undefined); req4.query = { q: '0812', limit: '50', evil: 'x' };
let err4 = 'sentinel';
mwLookup(req4, mkRes(), (err) => { err4 = err; });
check('query valid tanpa err', err4 === undefined);
check('evil dibuang (stripUnknown)', req4.query.evil === undefined, JSON.stringify(req4.query));
check('q terbawa', req4.query.q === '0812');
const req4b = mkReq(undefined); req4b.query = { q: 'ab' };
let err4b = null;
mwLookup(req4b, mkRes(), (err) => { err4b = err; });
check('query invalid -> 422', err4b && err4b.statusCode === 422);

console.log('T5 chatbot / otp / verify / oauth / profile / admin status');
const badCases = [
  ['chatbot kosong', schemas.chatbotSchema, { message: '  ' }],
  ['otp email ngawur', schemas.requestOtpSchema, { email: 'not-email' }],
  ['verify otp invalid', schemas.verifyOtpSchema, { email: 'a@b.co', otp_code: '123', otp_purpose: 'login' }],
  ['oauth token kosong', schemas.oauthLoginSchema, { jwt: 'short' }],
  ['admin status ngawur', schemas.adminBookingStatusSchema, { booking_status: 'Ngawur' }],
  ['admin login pendek', schemas.adminLoginSchema, { username: 'ad', password: '123' }],
  ['pricing minus', schemas.updatePricingSchema, { futsal_day: -1, futsal_night_weekend: 0, serbaguna: 0 }],
];
for (const [name, schema, body] of badCases) {
  const m = validate({ body: schema });
  const r = mkReq(body);
  let e = null;
  m(r, mkRes(), (err) => { e = err; });
  check(`${name} -> 422`, e && e.statusCode === 422, e ? e.message : 'tidak error!');
}

console.log('T5b profile update butuh salah satu field');
const mwProfile = validate({ body: schemas.updateProfileSchema });
const reqP = mkReq({ name: '' });
let eP = null;
mwProfile(reqP, mkRes(), (err) => { eP = err; });
check('profile kosong -> 422', eP && eP.statusCode === 422);
const reqP2 = mkReq({ name: ' Nama Baru ' });
let eP2 = 'sentinel';
mwProfile(reqP2, mkRes(), (err) => { eP2 = err; });
check('profile valid -> lolos', eP2 === undefined && reqP2.body.name === 'Nama Baru', String(eP2) + ' ' + JSON.stringify(reqP2.body));

console.log('T6 verify otp valid + oauth valid lolos validasi');
const reqV = mkReq({ email: 'user@mail.com', code: '1234' });
let eV = 'sentinel';
validate({ body: schemas.verifyOtpSchema })(reqV, mkRes(), (err) => { eV = err; });
check('verify otp body bersih', eV === undefined && reqV.body.code === '1234', String(eV));
const reqV2 = mkReq({ email: 'user@mail.com', code: 'abc' });
let eV2 = null;
validate({ body: schemas.verifyOtpSchema })(reqV2, mkRes(), (err) => { eV2 = err; });
check('verify otp kode huruf -> 422', eV2 && eV2.statusCode === 422);

console.log('T7 route modules load semua');
const routes = ['bookingRoutes', 'authRoutes', 'aiRoutes', 'adminRoutes', 'scheduleRoutes', 'index'];
for (const r of routes) {
  try {
    require(path.join(base, 'routes', r));
    check(`routes/${r} load`, true);
  } catch (e) {
    check(`routes/${r} load`, false, e.message);
  }
}

console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail === 0 ? 0 : 1);