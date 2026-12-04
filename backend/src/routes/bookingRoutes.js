const express = require('express');
const router = express.Router();
const {
  handleCreateBooking,
  handleLookupBooking,
  handleGetRecentBookings,
} = require('../controllers/bookingController');

router.post('/', handleCreateBooking);
router.get('/lookup', handleLookupBooking);
router.get('/recent', handleGetRecentBookings);

module.exports = router;
