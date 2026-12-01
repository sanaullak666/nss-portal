const express = require('express');
const router = express.Router();
const eventsController = require('../controllers/eventsController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'), scopeToUnit);

router.get('/', eventsController.listManagerEvents);
router.post('/', csrfProtection, eventsController.createEvent);
router.put('/:id', csrfProtection, eventsController.updateEvent);
router.patch('/:id/status', csrfProtection, eventsController.updateEventStatus);
router.delete('/:id', csrfProtection, eventsController.deleteEvent);

router.get('/:id/signups', eventsController.listEventSignups);
router.patch('/:id/signups/:signupId', csrfProtection, eventsController.updateSignupStatus);
router.post('/:id/signups/bulk', csrfProtection, eventsController.bulkUpdateSignupStatus);

module.exports = router;
