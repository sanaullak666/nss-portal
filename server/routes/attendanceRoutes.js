const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');
const { qrCheckinLimiter } = require('../middleware/rateLimiter');

router.use(requireAuth, mustChangePasswordGuard, requireRole('volunteer'));

router.post('/checkin', qrCheckinLimiter, csrfProtection, attendanceController.volunteerQrCheckin);
router.get('/my', attendanceController.listMyAttendance);

module.exports = router;
