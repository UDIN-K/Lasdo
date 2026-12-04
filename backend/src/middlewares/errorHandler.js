function errorHandler(err, req, res, next) {
  console.error('[Error Handler]', err);

  const statusCode = err.statusCode || 500;
  // Jangan bocorkan pesan error internal (mis. pesan Appwrite) ke client produksi
  const message =
    statusCode >= 500
      ? 'Terjadi kesalahan pada server. Coba lagi beberapa saat.'
      : err.message || 'Permintaan tidak dapat diproses.';

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

module.exports = {
  errorHandler,
};