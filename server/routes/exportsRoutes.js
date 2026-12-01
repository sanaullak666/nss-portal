const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'), scopeToUnit);

router.get('/volunteer-hours', dashboardController.exportVolunteerHours);
router.get('/unit-report', dashboardController.exportUnitReport);

module.exports = router;
