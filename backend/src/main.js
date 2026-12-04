/**
 * Entrypoint Appwrite Function — adapter Express.
 *
 * Executor memanggil export default dan menerima context { req, res }.
 * Express app dijalankan pada server lokal in-process (port acak) lalu
 * request di-forward; response dikembalikan sebagai Fetch Response
 * (native response, didukung runtime Node 18+).
 */
const http = require('http');
const app = require('../server');

let server;
let port;

function ensureServer() {
  if (server && server.listening) return Promise.resolve();
  if (server) {
    return new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
  }
  server = http.createServer(app);
  return new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
    server.listen(0, '127.0.0.1');
  }).then(() => {
    port = server.address().port;
  });
}

function forwardHeaders(req) {
  const headers = {};
  for (const [key, value] of Object.entries(req.headers || {})) {
    if (typeof value === 'string') headers[key] = value;
    else if (Array.isArray(value)) headers[key] = value.join(', ');
  }
  // Host header harus menunjuk server lokal, bukan domain Appwrite
  headers.host = `127.0.0.1:${port}`;
  headers['x-forwarded-host'] = req.hostName || req.host || headers.host;
  return headers;
}

async function collectBody(req) {
  if (req.bodyBinary && req.bodyBinary.length > 0) {
    return Buffer.from(req.bodyBinary);
  }
  if (typeof req.bodyText === 'string' && req.bodyText.length > 0) {
    return Buffer.from(req.bodyText);
  }
  return undefined;
}

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': 'Content-Type,Authorization,X-Requested-With',
};

function preflightResponse() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

async function functionHandler(context = {}) {
  const { req, res, log, error } = context;
  const method = (req && req.method) || 'GET';
  if (log) log(`[lasdo-backend] ${method} ${(req && req.path) || '/'}`);

  // Preflight CORS ditangani langsung di adapter (edge Appwrite gagal forward OPTIONS)
  if (method === 'OPTIONS') return preflightResponse();

  await ensureServer();

  const url = `http://127.0.0.1:${port}${(req && req.path) || '/'}${req.queryString ? `?${req.queryString}` : ''}`;

  const fetchOptions = { method, headers: forwardHeaders(req) };
  if (method !== 'GET' && method !== 'HEAD') {
    const body = await collectBody(req);
    if (body) fetchOptions.body = body;
  }

  let upstream;
  try {
    upstream = await fetch(url, fetchOptions);
  } catch (err) {
    if (error) error(err.message);
    return res.json(
      { success: false, message: 'Backend tidak dapat memproses request.' },
      500
    );
  }

  const bodyBuffer = Buffer.from(await upstream.arrayBuffer());
  const headers = {};
  upstream.headers.forEach((value, key) => {
    headers[key] = value;
  });

  // Native response (Fetch API Response) didukung runtime Node 18+
  return new Response(bodyBuffer, {
    status: upstream.status,
    headers,
  });
}

module.exports = functionHandler;
module.exports.default = functionHandler;

// Fallback: jika dijalankan langsung (node src/main.js), jalankan server HTTP biasa.
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  http.createServer(app).listen(PORT, '0.0.0.0', () => {
    console.log(`[lasdo-backend] Local dev server di http://localhost:${PORT}`);
  });
}