const express = require('express');
const router = express.Router();
const {
  handleRequestOtp,
  handleVerifyOtp,
} = require('../controllers/authController');

router.post('/otp', handleRequestOtp);
router.post('/verify', handleVerifyOtp);

module.exports = router;
