const express = require('express');
const router = express.Router();
const {
  handleRequestOtp,
  handleVerifyOtp,
  handleOAuthLogin,
  handleGetProfile,
  handleUpdateProfile,
} = require('../controllers/authController');
const { customerAuthMiddleware } = require('../middlewares/authMiddleware');

router.post('/otp', handleRequestOtp);
router.post('/verify', handleVerifyOtp);
router.post('/oauth', handleOAuthLogin);
router.get('/me', customerAuthMiddleware, handleGetProfile);
router.put('/profile', customerAuthMiddleware, handleUpdateProfile);

module.exports = router;
