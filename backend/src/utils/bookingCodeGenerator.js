/**
 * Generate kode booking unik. Format: LFF-YYMM-NNN (contoh: LFF-2612-042).
 * Appwrite TablesDB tidak mendukung LIKE, jadi sequence diganti
 * acak + retry bila bertabrakan dengan unique index booking_code.
 */
async function generateBookingCode() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `LFF-${yy}${mm}-`;

  const { tablesDB, sdk, DATABASE_ID, TABLES } = require('../db/tablesdb');

  const exists = async (code) => {
    const res = await tablesDB.listRows(DATABASE_ID, TABLES.bookings, [
      sdk.Query.equal('booking_code', code),
      sdk.Query.limit(1),
    ]);
    return res.total > 0;
  };

  try {
    const monthRows = await tablesDB.listRows(DATABASE_ID, TABLES.bookings, [
      sdk.Query.greaterThan('created_at', `${now.getFullYear()}-${mm}-01T00:00:00.000Z`),
      sdk.Query.limit(1),
    ]);
    let base = (monthRows.total || 0) + 1;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = `${prefix}${String(base + attempt).padStart(3, '0')}`;
      if (!(await exists(code))) return code;
      base += 20;
    }
    const rand = Math.floor(100 + Math.random() * 900);
    return `${prefix}${rand}`;
  } catch (error) {
    const rand = Math.floor(100 + Math.random() * 900);
    return `${prefix}${rand}`;
  }
}

module.exports = {
  generateBookingCode,
};
