/**
 * Login OAuth2 (Google / Discord) via Appwrite Auth.
 *
 * Alur:
 *   1. Frontend -> account.createOAuth2Token(provider) -> redirect ke Google/Discord.
 *   2. Google/Discord redirect balik ke success URL dengan ?userId=&secret=.
 *   3. Frontend -> account.createSession(userId, secret) -> account.createJWT().
 *   4. Frontend POST /auth/oauth { jwt } -> service ini verifikasi JWT Appwrite,
 *      upsert baris customers, lalu controller menandatangani token pelanggan.
 */
const sdk = require('node-appwrite');
const { tablesDB, DATABASE_ID, TABLES } = require('../db/tablesdb');

function appwriteClient(jwt) {
  return new sdk.Client()
    .setEndpoint(
      process.env.APPWRITE_ENDPOINT || 'https://sgp.cloud.appwrite.io/v1'
    )
    .setProject(
      process.env.APPWRITE_PROJECT_ID ||
        process.env.APPWRITE_PROJECT ||
        process.env.APPWRITE_FUNCTION_PROJECT_ID ||
        '6b12ee150021c729a656'
    )
    .setJWT(jwt);
}

function nameFromAccount(user) {
  const name = String((user && user.name) || '').trim();
  if (name) return name;
  const prefix = String((user && user.email) || 'pelanggan').split('@')[0];
  const cleaned = prefix.replace(/[._-]+/g, ' ').trim();
  const parts = cleaned
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return parts.join(' ') || 'Pelanggan';
}

function normalize(row) {
  const out = { ...row, id: row.$id };
  delete out.$id;
  return out;
}

/**
 * Verifikasi JWT Appwrite milik user yang sudah login OAuth, lalu buat/perbarui
 * baris customers. Throw error 401 kalau JWT tidak valid.
 */
async function upsertCustomerFromOAuth(jwt) {
  if (!jwt || typeof jwt !== 'string') {
    const err = new Error('Token login tidak valid.');
    err.statusCode = 400;
    throw err;
  }

  const account = new sdk.Account(appwriteClient(jwt));
  let user;
  try {
    user = await account.get();
  } catch {
    const err = new Error('Sesi login kedaluwarsa. Silakan coba lagi.');
    err.statusCode = 401;
    throw err;
  }

  const email = String((user && user.email) || '')
    .trim()
    .toLowerCase();
  if (!email) {
    const err = new Error(
      'Akun OAuth tidak mengembalikan email aktif. Hubungi pengelola.'
    );
    err.statusCode = 400;
    throw err;
  }

  const now = new Date().toISOString();
  const existing = await tablesDB.listRows(DATABASE_ID, TABLES.customers, [
    sdk.Query.equal('email', email),
    sdk.Query.limit(1),
  ]);

  if (existing.rows && existing.rows.length > 0) {
    const row = existing.rows[0];
    const patch = { last_login_at: now };
    if (!row.name) patch.name = nameFromAccount(user);
    await tablesDB.updateRow(DATABASE_ID, TABLES.customers, row.$id, patch);
    return normalize({ ...row, ...patch });
  }

  const created = await tablesDB.createRow(
    DATABASE_ID,
    TABLES.customers,
    sdk.ID.unique(),
    {
      email,
      name: nameFromAccount(user),
      phone: '',
      created_at: now,
      last_login_at: now,
    }
  );
  return normalize(created);
}

module.exports = {
  upsertCustomerFromOAuth,
};