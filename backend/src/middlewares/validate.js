/**
 * Middleware validasi berbasis skema Joi.
 *
 * Dipakai sebagai factory:
 *   router.post('/', validate({ body: bookingSchema }), handleCreateBooking);
 *
 * Perilaku:
 * - Menolak (422) dengan daftar error terstruktur kalau body/query/params
 *   tidak sesuai skema; request tidak pernah masuk ke controller.
 * - Body valid ditulis ulang (trim + nilai ter-normalisasi dari Joi) ke
 *   req.body/req.query/req.params supaya controller/Service menerima data
 *   bersih. Kunci tambahan di luar skema dibuang (stripUnknown).
 */
const Joi = require('joi');

const LABELS = {
  body: 'Body',
  query: 'Query parameter',
  params: 'Path parameter',
};

function validateSource(schema, source, sourceKey, label, req, res, next) {
  // 'presence' dibiarkan default (optional): field wajib sudah ditandai
  // .required() per-skema; kalau dipaksa 'required' global, field yang punya
  // .default() (mis. duration booking) jadi ikut wajib & pesan error bahasa Inggris.
  const { error, value } = schema.validate(source, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    const details = error.details.map((detail) => ({
      field: detail.path.join('.') || '_',
      message: detail.message,
    }));

    const err = new Error(`${label} tidak valid.`);
    err.statusCode = 422;
    err.details = details;
    return next(err);
  }

  // Express 5 membuat req.query getter-only → pakai defineProperty supaya
  // nilai bersih dari Joi benar-benar terpasang dan diteruskan ke controller.
  Object.defineProperty(req, sourceKey, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
  return next();
}

/**
 * @param {{ body?: Joi.ObjectSchema, query?: Joi.ObjectSchema, params?: Joi.ObjectSchema }} schemas
 */
function validate(schemas) {
  return (req, res, next) => {
    const sources = [
      ['body', schemas.body, req.body],
      ['query', schemas.query, req.query],
      ['params', schemas.params, req.params],
    ].filter(([, schema]) => Boolean(schema));

    let index = 0;

    const runNext = (err) => {
      if (err) return next(err);
      if (index >= sources.length) return next();
      const [source, schema, payload] = sources[index];
      index += 1;
      return validateSource(schema, payload, source, LABELS[source], req, res, runNext);
    };

    return runNext();
  };
}

module.exports = { validate, Joi };