const NotificationModel = require('../models/notificationModel');
const {
  getVapidConfig,
  notifyUsers,
  dispatchScheduledNotifications
} = require('../services/pushService');

exports.getVapidPublicKey = (req, res) => {
  const { configured, publicKey } = getVapidConfig();
  return res.json({
    success: true,
    configured,
    publicKey: configured ? publicKey : null
  });
};

exports.subscribe = async (req, res) => {
  const { endpoint, keys } = req.body || {};
  const p256dh = keys?.p256dh;
  const auth = keys?.auth;

  if (!endpoint || typeof endpoint !== 'string' || !/^https?:\/\//i.test(endpoint.trim())) {
    return res.status(400).json({ success: false, error: 'Valid push subscription endpoint is required.' });
  }
  if (!p256dh || !auth || typeof p256dh !== 'string' || typeof auth !== 'string') {
    return res.status(400).json({ success: false, error: 'Push subscription encryption keys are required.' });
  }

  try {
    const id = await NotificationModel.upsertSubscription({
      userId: req.user.id,
      endpoint: endpoint.trim(),
      p256dh: p256dh.trim(),
      auth: auth.trim(),
      userAgent: req.get('User-Agent') || null
    });
    return res.status(201).json({ success: true, subscriptionId: id });
  } catch (err) {
    console.error('Push Subscribe Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to save push notification subscription.' });
  }
};

exports.unsubscribe = async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint || typeof endpoint !== 'string') {
    return res.status(400).json({ success: false, error: 'Subscription endpoint is required.' });
  }

  try {
    await NotificationModel.deleteSubscriptionByEndpoint(req.user.id, endpoint.trim());
    return res.json({ success: true });
  } catch (err) {
    console.error('Push Unsubscribe Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to remove push subscription.' });
  }
};

exports.listMyNotifications = async (req, res) => {
  try {
    try {
      await dispatchScheduledNotifications();
    } catch (syncErr) {
      console.error('Scheduled Notification Sync Error:', syncErr.message);
    }

    const [notifications, unreadCount, serverHasSubscription] = await Promise.all([
      NotificationModel.listForUser(req.user.id, req.query.limit),
      NotificationModel.getUnreadCount(req.user.id),
      NotificationModel.hasSubscriptionForUser(req.user.id)
    ]);
    const { configured } = getVapidConfig();

    return res.json({
      success: true,
      pushConfigured: configured,
      serverHasSubscription,
      unreadCount,
      notifications
    });
  } catch (err) {
    console.error('List Notifications Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load notifications.' });
  }
};

exports.markNotificationRead = async (req, res) => {
  const notifId = Number(req.params.id);
  if (!Number.isInteger(notifId) || notifId <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid notification ID.' });
  }

  try {
    await NotificationModel.markRead(req.user.id, notifId);
    const unreadCount = await NotificationModel.getUnreadCount(req.user.id);
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('Mark Notification Read Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notification as read.' });
  }
};

exports.markAllNotificationsRead = async (req, res) => {
  try {
    await NotificationModel.markAllRead(req.user.id);
    return res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('Mark All Notifications Read Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notifications as read.' });
  }
};

exports.sendTestNotification = async (req, res) => {
  const { configured } = getVapidConfig();
  if (!configured) {
    return res.status(503).json({
      success: false,
      error: 'Push notifications are not configured yet on the server (missing VAPID keys).'
    });
  }

  const roleHome =
    req.user.role === 'admin'
      ? '/admin/dashboard'
      : req.user.role === 'coordinator'
      ? '/coordinator/dashboard'
      : '/volunteer/dashboard';

  try {
    const result = await notifyUsers({
      userIds: [req.user.id],
      category: 'general',
      title: 'NSS PU Notifications Active',
      body: 'You will now receive instant alerts for events, attendance, OD updates, certificates, and notices.',
      url: roleHome,
      tag: `test-${req.user.id}`
    });
    return res.json({
      success: true,
      sent: result.push.sent,
      message:
        result.push.sent > 0
          ? 'Test push notification sent to your subscribed device(s)!'
          : 'Notification saved, but no active browser/PWA device subscription was found.'
    });
  } catch (err) {
    console.error('Send Test Push Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send test push notification.' });
  }
};

exports.runScheduledCronDispatch = async (req, res) => {
  const expectedSecret = (process.env.CRON_SECRET || '').trim();
  if (expectedSecret) {
    const authHeader = req.get('authorization') || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const querySecret = String(req.query.secret || '').trim();
    if (bearer !== expectedSecret && querySecret !== expectedSecret) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
  }

  try {
    const stats = await dispatchScheduledNotifications();
    return res.json({ success: true, ...stats, timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Cron Dispatch Error:', err);
    return res.status(500).json({ success: false, error: 'Scheduled dispatch failed.' });
  }
};
