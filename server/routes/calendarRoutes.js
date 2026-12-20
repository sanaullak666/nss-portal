const express = require('express');
const router = express.Router();
const calendarController = require('../controllers/calendarController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard);

router.get('/', calendarController.getCalendarData);
router.post('/holidays', requireRole('admin'), csrfProtection, calendarController.createHoliday);
router.post('/holidays/bulk', requireRole('admin'), csrfProtection, calendarController.createBulkHolidays);
router.post('/holidays/notify', requireRole('admin'), csrfProtection, calendarController.notifyCalendarPublish);
router.put('/holidays/:id', requireRole('admin'), csrfProtection, calendarController.updateHoliday);
router.delete('/holidays/:id', requireRole('admin'), csrfProtection, calendarController.deleteHoliday);

module.exports = router;
