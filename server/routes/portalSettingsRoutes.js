const express = require('express');
const router = express.Router();
const applicantsController = require('../controllers/applicantsController');
const certificatesController = require('../controllers/certificatesController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'));

router.get('/', applicantsController.getPortalSettings);
router.patch('/registrations', csrfProtection, applicantsController.updateAcceptingRegistrations);
router.patch('/registration-year', requireRole('admin'), csrfProtection, applicantsController.updateRegistrationYear);
router.patch('/required-hours', requireRole('admin'), csrfProtection, certificatesController.updateRequiredAttendancePct);
router.patch('/required-attendance', requireRole('admin'), csrfProtection, certificatesController.updateRequiredAttendancePct);
router.patch('/completion-certificate', requireRole('admin'), csrfProtection, certificatesController.updateCompletionCertEnabled);

module.exports = router;
