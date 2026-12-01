const express = require('express');
const router = express.Router();
const applicantsController = require('../controllers/applicantsController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'));

router.get('/', applicantsController.getPortalSettings);
router.patch('/registrations', csrfProtection, applicantsController.updateAcceptingRegistrations);

module.exports = router;
