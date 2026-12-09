const express = require('express');
const router = express.Router();
const {
  handleCreateBooking,
  handleLookupBooking,
  handleGetRecentBookings,
} = require('../controllers/bookingController');
const { validate } = require('../middlewares/validate');
const {
  createBookingSchema,
  lookupBookingSchema,
} = require('../schemas');

router.post('/', validate({ body: createBookingSchema }), handleCreateBooking);
router.get('/lookup', validate({ query: lookupBookingSchema }), handleLookupBooking);
router.get('/recent', handleGetRecentBookings);

module.exports = router;
