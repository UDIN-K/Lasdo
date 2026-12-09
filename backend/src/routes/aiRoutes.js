const express = require('express');
const router = express.Router();
const { handleChatbot } = require('../controllers/aiController');
const { validate } = require('../middlewares/validate');
const { chatbotSchema } = require('../schemas');

// Public Chatbot FAQ
router.post('/chatbot', validate({ body: chatbotSchema }), handleChatbot);

module.exports = router;
