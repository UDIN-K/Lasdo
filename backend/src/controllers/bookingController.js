const {
  createBooking,
  lookupBooking,
  getAllBookings,
  getRecentBookings,
  updateBookingStatus,
} = require('../services/bookingService');
const { sendBookingConfirmationEmail } = require('../services/emailService');

async function handleCreateBooking(req, res, next) {
  try {
    const result = await createBooking(req.body);
    const emailNotification = await sendBookingConfirmationEmail(result.booking);
    const isBankTransfer = result.booking.payment_method === 'Transfer Bank';

    res.status(201).json({
      success: true,
      message: isBankTransfer
        ? 'Pesanan berhasil dibuat! Silakan lakukan transfer bank sesuai nomor rekening/VA.'
        : 'Pesanan berhasil dibuat! Silakan lakukan pembayaran via QRIS.',
      data: {
        ...result,
        emailNotification,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function handleLookupBooking(req, res, next) {
  try {
    const { q } = req.query;
    const booking = await lookupBooking(q);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Pesanan tidak ditemukan dengan kode booking atau nomor HP tersebut.',
      });
    }

    res.json({
      success: true,
      data: booking,
    });
  } catch (error) {
    next(error);
  }
}

async function handleGetRecentBookings(req, res, next) {
  try {
    const bookings = await getRecentBookings(req.query.limit);
    res.json({
      success: true,
      data: { bookings },
    });
  } catch (error) {
    next(error);
  }
}

async function handleGetAdminBookings(req, res, next) {
  try {
    const result = await getAllBookings(req.query);
    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function handleUpdateBookingStatus(req, res, next) {
  try {
    const { id } = req.params;
    const updated = await updateBookingStatus(id, req.body);
    res.json({
      success: true,
      message: 'Status pesanan berhasil diperbarui.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  handleCreateBooking,
  handleLookupBooking,
  handleGetRecentBookings,
  handleGetAdminBookings,
  handleUpdateBookingStatus,
};
