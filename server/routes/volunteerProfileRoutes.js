const express = require('express');
const router = express.Router();
const volunteerProfileController = require('../controllers/volunteerProfileController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('volunteer'));

router.get('/', volunteerProfileController.getProfile);
router.put('/', csrfProtection, volunteerProfileController.updateProfile);
router.get('/id-card/qr', volunteerProfileController.getMyIdCardQr);
router.get('/id-card/pdf', volunteerProfileController.downloadMyIdCardPdf);

module.exports = router;
