const { tablesDB, sdk, DATABASE_ID, TABLES } = require('../db/tablesdb');
const { DEFAULT_PRICING } = require('../config/constants');

const PRICING_ROW_ID = 'current';

let cachedPricing = null;

async function getPricing() {
  if (cachedPricing) return cachedPricing;

  let row;
  try {
    row = await tablesDB.getRow(DATABASE_ID, TABLES.pricing, PRICING_ROW_ID);
  } catch (err) {
    if (err && err.code === 404) row = null;
    else throw err;
  }

  if (!row) {
    const created = await tablesDB.createRow(DATABASE_ID, TABLES.pricing, PRICING_ROW_ID, {
      futsal_day: DEFAULT_PRICING.futsal_day,
      futsal_night_weekend: DEFAULT_PRICING.futsal_night_weekend,
      serbaguna: DEFAULT_PRICING.serbaguna,
      updated_at: new Date().toISOString(),
    });
    row = created;
  }

  cachedPricing = {
    futsal_day: row.futsal_day,
    futsal_night_weekend: row.futsal_night_weekend,
    serbaguna: row.serbaguna,
    updated_at: row.updated_at,
  };
  return cachedPricing;
}

async function updatePricing({ futsal_day, futsal_night_weekend, serbaguna }) {
  await getPricing(); // pastikan row pricing sudah ada

  const updated = await tablesDB.updateRow(DATABASE_ID, TABLES.pricing, PRICING_ROW_ID, {
    futsal_day: parseInt(futsal_day, 10),
    futsal_night_weekend: parseInt(futsal_night_weekend, 10),
    serbaguna: parseInt(serbaguna, 10),
    updated_at: new Date().toISOString(),
  });

  cachedPricing = {
    futsal_day: updated.futsal_day,
    futsal_night_weekend: updated.futsal_night_weekend,
    serbaguna: updated.serbaguna,
    updated_at: updated.updated_at,
  };
  return cachedPricing;
}

module.exports = {
  getPricing,
  updatePricing,
};