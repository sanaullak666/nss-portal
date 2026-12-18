const express = require('express');
const router = express.Router();
const notificationsController = require('../controllers/notificationsController');
const { requireAuth, mustChangePasswordGuard } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.get('/debug', requireAuth, notificationsController.getDebugStatus);

router.use(requireAuth, mustChangePasswordGuard);

router.get('/', notificationsController.listMyNotifications);
router.get('/vapid-public-key', notificationsController.getVapidPublicKey);
router.post('/subscribe', csrfProtection, notificationsController.subscribe);
router.post('/unsubscribe', csrfProtection, notificationsController.unsubscribe);
router.patch('/:id/read', csrfProtection, notificationsController.markNotificationRead);
router.post('/read-all', csrfProtection, notificationsController.markAllNotificationsRead);
router.post('/test', csrfProtection, notificationsController.sendTestNotification);

module.exports = router;
