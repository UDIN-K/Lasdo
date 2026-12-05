const express = require('express');
const router = express.Router();
const {
  handleRequestOtp,
  handleVerifyOtp,
  handleOAuthLogin,
} = require('../controllers/authController');

router.post('/otp', handleRequestOtp);
router.post('/verify', handleVerifyOtp);
router.post('/oauth', handleOAuthLogin);

module.exports = router;
