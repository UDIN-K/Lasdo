const express = require('express');
const router = express.Router();
const {
  handleAdminLogin,
  handleGetPricing,
  handleUpdatePricing,
} = require('../controllers/adminController');
const {
  handleGetAdminBookings,
  handleUpdateBookingStatus,
} = require('../controllers/bookingController');
const {
  handleCrowdPrediction,
  handleClassifyIntent,
  handleGetAnalytics,
} = require('../controllers/aiController');
const { authMiddleware } = require('../middlewares/authMiddleware');
const { validate } = require('../middlewares/validate');
const {
  adminBookingStatusSchema,
  adminLoginSchema,
  updatePricingSchema,
} = require('../schemas');

// Public Admin Login
router.post('/login', validate({ body: adminLoginSchema }), handleAdminLogin);

// Protected Admin Routes
router.get('/bookings', authMiddleware, handleGetAdminBookings);
router.patch('/bookings/:id', authMiddleware, validate({ body: adminBookingStatusSchema }), handleUpdateBookingStatus);
router.get('/pricing', authMiddleware, handleGetPricing);
router.put('/pricing', authMiddleware, validate({ body: updatePricingSchema }), handleUpdatePricing);

// AI & Data Science Admin Routes
router.get('/crowd-prediction', authMiddleware, handleCrowdPrediction);
router.post('/classify-intent', authMiddleware, handleClassifyIntent);
router.get('/analytics', authMiddleware, handleGetAnalytics);

module.exports = router;
