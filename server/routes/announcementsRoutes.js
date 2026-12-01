const express = require('express');
const router = express.Router();
const announcementsController = require('../controllers/announcementsController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard);

router.get('/', requireRole('admin', 'coordinator', 'volunteer'), scopeToUnit, announcementsController.listAnnouncements);
router.get('/recipients-count', requireRole('admin', 'coordinator'), scopeToUnit, announcementsController.getRecipientsCount);
router.post('/', requireRole('admin', 'coordinator'), scopeToUnit, csrfProtection, announcementsController.createAndSendAnnouncement);

module.exports = router;
