const express = require('express');
const router = express.Router();
const recommendationsController = require('../controllers/recommendationsController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole
} = require('../middleware/authMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('volunteer'));

router.get('/', recommendationsController.getRecommendations);

module.exports = router;
