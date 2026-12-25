const express = require('express');
const router = express.Router();
const legacyController = require('../controllers/legacyController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin'));

router.get('/', legacyController.listAdminLegacyVolunteers);
router.post('/', csrfProtection, legacyController.createAdminLegacyVolunteer);
router.post('/:uid/approve', csrfProtection, legacyController.approveLegacyClaim);
router.patch('/:uid/attendance', csrfProtection, legacyController.updateLegacyAttendance);
router.post('/:uid/reset', csrfProtection, legacyController.resetLegacyClaim);

module.exports = router;
