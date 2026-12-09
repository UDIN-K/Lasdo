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
const { validate } = require('../middlewares/validate');
const {
  requestOtpSchema,
  verifyOtpSchema,
  oauthLoginSchema,
  updateProfileSchema,
} = require('../schemas');

router.post('/otp', validate({ body: requestOtpSchema }), handleRequestOtp);
router.post('/verify', validate({ body: verifyOtpSchema }), handleVerifyOtp);
router.post('/oauth', validate({ body: oauthLoginSchema }), handleOAuthLogin);
router.get('/me', customerAuthMiddleware, handleGetProfile);
router.put('/profile', customerAuthMiddleware, validate({ body: updateProfileSchema }), handleUpdateProfile);

module.exports = router;
