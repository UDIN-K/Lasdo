const {
  processChatbotMessage,
  getCrowdPrediction,
  getIntentClassification,
} = require('../services/aiService');
const { getAnalyticsSummary } = require('../services/analyticsService');

async function handleChatbot(req, res, next) {
  try {
    const { message } = req.body;
    const response = await processChatbotMessage(message);
    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    next(error);
  }
}

async function handleCrowdPrediction(req, res, next) {
  try {
    const { date, hour } = req.query;
    const result = await getCrowdPrediction(date, hour);
    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function handleClassifyIntent(req, res, next) {
  try {
    const input = req.body?.message ?? req.body?.text;
    const result = await getIntentClassification(input);
    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

async function handleGetAnalytics(req, res, next) {
  try {
    const summary = await getAnalyticsSummary();
    res.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  handleChatbot,
  handleCrowdPrediction,
  handleClassifyIntent,
  handleGetAnalytics,
};
