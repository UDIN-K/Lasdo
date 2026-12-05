// Cleanup helper untuk test di atas Appwrite TablesDB (menggantikan penghapusan sqlite).
// Butuh env APPWRITE_API_KEY. Tanpa key, fungsi hanya log dan dilewati.
const { sdk, DATABASE_ID, TABLES, listAll } = require('../src/db/tablesdb');

async function deleteTestBookings(dateStr, nameFragments = []) {
  if (!process.env.APPWRITE_API_KEY) {
    console.warn('[tests] APPWRITE_API_KEY tidak diset — cleanup booking dilewati.');
    return 0;
  }
  const rows = await listAll(TABLES.bookings, [sdk.Query.equal('date', dateStr)]);
  const toDelete = rows.filter((r) =>
    nameFragments.some((frag) => String(r.customer_name || '').includes(frag))
  );
  for (const row of toDelete) {
    const { tablesDB } = require('../src/db/tablesdb');
    await tablesDB.deleteRow(DATABASE_ID, TABLES.bookings, row.id);
  }
  return toDelete.length;
}

async function purgeTestBookings(dateStr) {
  if (!process.env.APPWRITE_API_KEY) return 0;
  const rows = await listAll(TABLES.bookings, [sdk.Query.equal('date', dateStr)]);
  for (const row of rows) {
    const { tablesDB } = require('../src/db/tablesdb');
    await tablesDB.deleteRow(DATABASE_ID, TABLES.bookings, row.id);
  }
  return rows.length;
}

module.exports = { deleteTestBookings, purgeTestBookings };