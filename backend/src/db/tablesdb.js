/**
 * Appwrite TablesDB data access layer (pengganti better-sqlite3).
 * Konfigurasi via environment variables:
 *   APPWRITE_ENDPOINT   (default https://sgp.cloud.appwrite.io/v1)
 *   APPWRITE_PROJECT_ID (default 6b12ee150021c729a656)
 *   APPWRITE_API_KEY    (server API key; fallback APPWRITE_FUNCTION_API_KEY ephemeral key di Appwrite Function)
 *   APPWRITE_DATABASE_ID (default lasdo)
 */
const sdk = require('node-appwrite');

const projectId =
  process.env.APPWRITE_PROJECT_ID ||
  process.env.APPWRITE_PROJECT ||
  process.env.APPWRITE_FUNCTION_PROJECT_ID ||
  '6b12ee150021c729a656';
const endpoint =
  process.env.APPWRITE_ENDPOINT || 'https://sgp.cloud.appwrite.io/v1';
const apiKey =
  process.env.APPWRITE_API_KEY || process.env.APPWRITE_FUNCTION_API_KEY || '';

if (!apiKey) {
  if (process.env.NODE_ENV !== 'test') {
    console.warn(
      '[tablesdb] APPWRITE_API_KEY belum diset — query ke TablesDB akan gagal. Set env var untuk backend production.'
    );
  }
}

const client = new sdk.Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);

const tablesDB = new sdk.TablesDB(client);

const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || 'lasdo';

const TABLES = {
  bookings: 'bookings',
  pricing: 'pricing',
  customers: 'customers',
  otpCodes: 'otp_codes',
};

const ROW_LIMIT = 500;

/**
 * Normalize sebuah TablesDB row menjadi objek plain snake_case
 * dengan `id` = row $id (supaya kode lama yang pakai row.id tetap jalan).
 */
function normalizeRow(row) {
  const out = {};
  for (const [key, value] of Object.entries(row || {})) {
    if (key.startsWith('$') && key !== '$id') continue;
    if (key === '$id') {
      out.id = value;
      continue;
    }
    out[key] = value;
  }
  return out;
}

/** Ambil semua row memenuhi `queries`, looping sampai habis (Appwrite paginasi). */
async function listAll(tableId, queries = []) {
  const all = [];
  let offset = 0;
  for (;;) {
    const page = await tablesDB.listRows(DATABASE_ID, tableId, [
      ...queries,
      sdk.Query.limit(ROW_LIMIT),
      sdk.Query.offset(offset),
    ]);
    for (const row of page.rows) all.push(normalizeRow(row));
    const total = typeof page.total === 'number' ? page.total : null;
    offset += page.rows.length;
    if (page.rows.length < ROW_LIMIT) break;
    if (total !== null && offset >= total) break;
    if (total === null && page.rows.length === 0) break;
  }
  return all;
}

async function listOne(tableId, queries) {
  const res = await tablesDB.listRows(DATABASE_ID, tableId, [
    ...queries,
    sdk.Query.limit(1),
  ]);
  if (!res.rows || res.rows.length === 0) return null;
  return normalizeRow(res.rows[0]);
}

module.exports = {
  client,
  tablesDB,
  sdk,
  DATABASE_ID,
  TABLES,
  normalizeRow,
  listAll,
  listOne,
};