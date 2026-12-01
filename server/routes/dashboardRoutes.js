const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');

router.use(requireAuth, mustChangePasswordGuard);

router.get('/admin', requireRole('admin'), dashboardController.getAdminDashboard);
router.get('/coordinator', requireRole('coordinator'), scopeToUnit, dashboardController.getCoordinatorDashboard);
router.get('/volunteer', requireRole('volunteer'), dashboardController.getVolunteerDashboard);

module.exports = router;
