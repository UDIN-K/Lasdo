const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

process.env.OTP_PEPPER = 'test-pepper';

const dbPath = require.resolve('../src/db/tablesdb');
const email = 'pelanggan@example.com';
const code = '123456';
const codeHash = crypto
  .createHash('sha256')
  .update(`${email}:${code}:${process.env.OTP_PEPPER}`)
  .digest('hex');

const calls = {
  deleted: [],
  updated: [],
};

const fakeDb = {
  tablesDB: {
    async listRows() {
      return { rows: [] };
    },
    async createRow(_databaseId, _tableId, _rowId, data) {
      return { $id: 'customer-id', ...data };
    },
    async updateRow(_databaseId, _tableId, rowId, data) {
      calls.updated.push({ rowId, data });
      return { $id: rowId, ...data };
    },
    async deleteRow(_databaseId, _tableId, rowId) {
      calls.deleted.push({ rowId });
      return {};
    },
  },
  sdk: {
    Query: {
      equal: (attribute, value) => ({ attribute, value }),
      limit: (value) => ({ limit: value }),
    },
    ID: { unique: () => 'unique-id' },
  },
  DATABASE_ID: 'lasdo',
  TABLES: {
    otpCodes: 'otp_codes',
    customers: 'customers',
  },
  async listAll() {
    return [
      {
        id: 'otp-id',
        email,
        code_hash: codeHash,
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        attempts: 0,
        consumed: 0,
        created_at: new Date().toISOString(),
      },
    ];
  },
};

require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: fakeDb,
};

const { verifyOtp } = require('../src/services/otpService');

test('OTP yang berhasil dipakai langsung dihapus dari tabel', async () => {
  await verifyOtp(email, code);

  assert.deepEqual(calls.deleted, [{ rowId: 'otp-id' }]);
  assert.deepEqual(calls.updated, []);
});
