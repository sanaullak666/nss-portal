const express = require('express');
const router = express.Router();
const eventsController = require('../controllers/eventsController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('volunteer'));

router.get('/', eventsController.listVolunteerEvents);
router.post('/:id/signup', csrfProtection, eventsController.signupForEvent);
router.delete('/:id/signup', csrfProtection, eventsController.cancelVolunteerSignup);

module.exports = router;
