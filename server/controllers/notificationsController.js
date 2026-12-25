const crypto = require('crypto');
const NotificationModel = require('../models/notificationModel');
const {
  getVapidConfig,
  notifyUsers,
  dispatchScheduledNotifications
} = require('../services/pushService');
const {
  getTelegramConfig,
  getTelegramWebhookSecret,
  createTelegramDeepLink,
  verifyTelegramLinkToken,
  escapeHtml,
  sendTelegramMessage
} = require('../utils/telegramService');
const { bumpSyncVersion } = require('../utils/syncState');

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
    await bumpSyncVersion().catch(() => {});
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
    await bumpSyncVersion().catch(() => {});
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

    const [notifications, unreadCount, serverHasSubscription, telegramStatus] = await Promise.all([
      NotificationModel.listForUser(req.user.id, req.query.limit),
      NotificationModel.getUnreadCount(req.user.id),
      NotificationModel.hasSubscriptionForUser(req.user.id),
      NotificationModel.getTelegramStatusForUser(req.user.id).catch(() => ({ linked: false }))
    ]);
    const { configured } = getVapidConfig();
    const tgConfig = getTelegramConfig();

    return res.json({
      success: true,
      pushConfigured: configured,
      serverHasSubscription,
      telegramConfigured: tgConfig.configured,
      telegramBotUsername: tgConfig.botUsername || null,
      telegramLinked: Boolean(telegramStatus?.linked),
      telegramUsername: telegramStatus?.telegramUsername || null,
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
    await bumpSyncVersion().catch(() => {});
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
    await bumpSyncVersion().catch(() => {});
    return res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('Mark All Notifications Read Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to mark notifications as read.' });
  }
};

exports.sendTestNotification = async (req, res) => {
  const { configured, keysPresent, subjectValid, subjectError } = getVapidConfig();
  const tgConfig = getTelegramConfig();
  const tgStatus = await NotificationModel.getTelegramStatusForUser(req.user.id).catch(() => ({ linked: false }));
  const canTryTelegram = Boolean(tgConfig.configured && tgStatus?.linked);

  if (!subjectValid && !canTryTelegram) {
    return res.status(503).json({
      success: false,
      error: subjectError || 'VAPID_SUBJECT is invalid on the server.'
    });
  }
  if ((!configured || !keysPresent) && !canTryTelegram) {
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
    const subscriptionsFound = Number(result.subscriptionsFound || 0);
    const sent = Number(result.push?.sent || 0);
    const failed = Number(result.push?.failed || 0);
    const cleaned = Number(result.push?.cleaned || 0);
    const telegramSent = Number(result.telegram?.sent || 0);
    const errors = Array.isArray(result.push?.errors) ? result.push.errors : [];
    const statusList = Array.from(
      new Set(errors.map((e) => e.status).filter((s) => s !== null && s !== undefined))
    ).join(', ');

    let message;
    if (sent > 0 && failed === 0) {
      message =
        telegramSent > 0
          ? 'Test notification sent to your browser/PWA device(s) and Telegram!'
          : 'Test push notification sent to your subscribed device(s)!';
    } else if (telegramSent > 0 && subscriptionsFound === 0) {
      message = 'Test notification sent to your linked Telegram account!';
    } else if (telegramSent > 0 && sent === 0) {
      message = `Test sent on Telegram! (Browser push service rejected delivery with status ${statusList || 'unknown'}).`;
    } else if (subscriptionsFound === 0) {
      message = 'Notification saved, but no active browser/PWA device subscription or Telegram link was found for this account.';
    } else if (sent > 0 && failed > 0) {
      message = `Sent to ${sent} device(s), but ${failed} subscription(s) were rejected by the push service (status ${statusList || 'unknown'}).`;
    } else {
      message = `Notification saved (${subscriptionsFound} device subscription(s) found), but push service rejected delivery (status ${statusList || 'unknown'}).`;
    }

    return res.json({
      success: true,
      sent,
      failed,
      cleaned,
      telegramSent,
      subscriptionsFound,
      errors,
      message
    });
  } catch (err) {
    console.error('Send Test Push Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send test push notification.' });
  }
};

exports.getTelegramLink = async (req, res) => {
  try {
    const { configured, botUsername } = getTelegramConfig();
    const status = await NotificationModel.getTelegramStatusForUser(req.user.id);
    const deepLink = configured ? createTelegramDeepLink(req.user.id) : null;

    return res.json({
      success: true,
      configured,
      botUsername: botUsername || null,
      deepLink,
      linked: Boolean(status.linked),
      telegramUsername: status.telegramUsername,
      linkedAt: status.linkedAt
    });
  } catch (err) {
    console.error('Get Telegram Link Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate Telegram connection link.' });
  }
};

exports.unlinkTelegram = async (req, res) => {
  try {
    await NotificationModel.unlinkTelegramForUser(req.user.id);
    await bumpSyncVersion().catch(() => {});
    return res.json({ success: true, message: 'Telegram alerts disconnected for your account.' });
  } catch (err) {
    console.error('Unlink Telegram Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to disconnect Telegram.' });
  }
};

exports.handleTelegramWebhook = async (req, res) => {
  const expectedSecret = getTelegramWebhookSecret();
  if (expectedSecret) {
    const provided = String(req.get('x-telegram-bot-api-secret-token') || '').trim();
    const a = Buffer.from(provided);
    const b = Buffer.from(expectedSecret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
  }

  const msg = req.body?.message;
  const chatId = msg?.chat?.id;
  const text = typeof msg?.text === 'string' ? msg.text.trim() : '';
  const contact = msg?.contact;

  if (!chatId || (!text && !contact)) {
    return res.json({ ok: true });
  }

  try {
    if (contact?.phone_number) {
      const volUser = await NotificationModel.findActiveVolunteerUserByPhone(contact.phone_number);
      if (!volUser) {
        await sendTelegramMessage(
          chatId,
          '❌ This mobile number is not registered as an active NSS Volunteer.\n\nIf you registered with a different mobile number, log in to the portal and click <b>Connect Telegram</b> from the Notification Bell.',
          { replyMarkup: { remove_keyboard: true } }
        );
        return res.json({ ok: true });
      }

      if (!contact.user_id || !msg.from?.id || Number(contact.user_id) !== Number(msg.from.id)) {
        await sendTelegramMessage(
          chatId,
          '⚠️ Please tap the <b>📱 Share My Mobile Number</b> button below to share your own Telegram phone number.',
          {
            replyMarkup: {
              keyboard: [[{ text: '📱 Share My Mobile Number', request_contact: true }]],
              resize_keyboard: true,
              one_time_keyboard: true
            }
          }
        );
        return res.json({ ok: true });
      }

      const username = msg.from?.username || msg.chat?.username || null;
      await NotificationModel.linkTelegramChat(volUser.id, { chatId, username });
      await bumpSyncVersion().catch(() => {});

      await sendTelegramMessage(
        chatId,
        `✅ <b>Connected to NSS PU Portal!</b>\n\nVolunteer: <b>${escapeHtml(volUser.name || 'NSS Volunteer')}</b>${
          volUser.unit_number ? ` (${escapeHtml(volUser.unit_number)})` : ''
        }\n\nYou will now receive instant NSS event, OD, attendance, and certificate alerts right here.\nSend /stop anytime to disconnect.`,
        { replyMarkup: { remove_keyboard: true } }
      );
      return res.json({ ok: true });
    }

    if (text && /^[\d\s+\-()]{10,16}$/.test(text) && text.replace(/\D/g, '').length >= 10) {
      const volUser = await NotificationModel.findActiveVolunteerUserByPhone(text);
      if (!volUser) {
        await sendTelegramMessage(
          chatId,
          '❌ This mobile number is not registered as an active NSS Volunteer.\n\nIf you registered with a different mobile number, log in to the portal and click <b>Connect Telegram</b> from the Notification Bell.',
          { replyMarkup: { remove_keyboard: true } }
        );
        return res.json({ ok: true });
      }

      await sendTelegramMessage(
        chatId,
        '🔒 Mobile number found! To confirm ownership of this Telegram account, please tap <b>📱 Share My Mobile Number</b> below.',
        {
          replyMarkup: {
            keyboard: [[{ text: '📱 Share My Mobile Number', request_contact: true }]],
            resize_keyboard: true,
            one_time_keyboard: true
          }
        }
      );
      return res.json({ ok: true });
    }

    if (/^\/start(?:\s+|$)/i.test(text)) {
      const parts = text.split(/\s+/);
      const token = parts[1] || '';

      if (!token) {
        await sendTelegramMessage(
          chatId,
          'Welcome to <b>Pondicherry University NSS Alerts</b>!\n\nTap <b>📱 Share My Mobile Number</b> below to automatically link your active NSS Volunteer account using your registered applicant mobile number.\n\n<i>(Unit Leaders &amp; Admins: log in to the portal and click Connect Telegram from the Notification Bell.)</i>',
          {
            replyMarkup: {
              keyboard: [[{ text: '📱 Share My Mobile Number', request_contact: true }]],
              resize_keyboard: true,
              one_time_keyboard: true
            }
          }
        );
        return res.json({ ok: true });
      }

      const check = verifyTelegramLinkToken(token);
      if (!check.valid) {
        await sendTelegramMessage(
          chatId,
          `⚠️ Could not link your account: ${check.reason}\n\nPlease open the portal and click <b>Connect Telegram</b> again.`,
          { buttonText: 'Open NSS PU Portal', buttonUrl: '/login' }
        );
        return res.json({ ok: true });
      }

      const username = msg.from?.username || msg.chat?.username || null;
      const linked = await NotificationModel.linkTelegramChat(check.userId, { chatId, username });
      if (!linked) {
        await sendTelegramMessage(chatId, '❌ Account not found. Please log in to NSS PU Portal and try again.');
        return res.json({ ok: true });
      }
      await bumpSyncVersion().catch(() => {});

      const status = await NotificationModel.getTelegramStatusForUser(check.userId);
      const roleHome =
        status.userRole === 'admin'
          ? '/admin/dashboard'
          : status.userRole === 'coordinator'
          ? '/coordinator/dashboard'
          : '/volunteer/dashboard';

      await sendTelegramMessage(
        chatId,
        `✅ <b>Connected to NSS PU Portal!</b>\n\nAccount: <b>${escapeHtml(status.userName || 'NSS User')}</b> (${escapeHtml(status.userRole || 'member')})\n\nYou will now receive instant NSS alerts${
          status.userRole === 'admin' || status.userRole === 'coordinator' ? ' and 2FA login OTPs' : ''
        } right here.\nSend /stop anytime to disconnect.`,
        { buttonText: 'Open Dashboard', buttonUrl: roleHome }
      );
      return res.json({ ok: true });
    }

    if (/^\/(stop|unlink)(?:\s|$)/i.test(text)) {
      await NotificationModel.unlinkTelegramByChatIds([chatId]);
      await bumpSyncVersion().catch(() => {});
      await sendTelegramMessage(
        chatId,
        '🔕 Disconnected from NSS PU Portal notifications. You can reconnect anytime from your portal Notification Bell.'
      );
      return res.json({ ok: true });
    }

    await sendTelegramMessage(
      chatId,
      'This bot sends official Pondicherry University NSS notifications and verification OTPs. Send /stop to disconnect.',
      { buttonText: 'Open NSS PU Portal', buttonUrl: '/' }
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('[TELEGRAM WEBHOOK ERROR]', err?.message || err);
    return res.json({ ok: true });
  }
};

exports.getDebugStatus = async (req, res) => {
  try {
    const { configured, keysPresent, subjectValid, subjectError, publicKeyPrefix } = getVapidConfig();
    const subs = await NotificationModel.getSubscriptionsDetailedForUser(req.user.id);
    const safeHost = (ep) => {
      try {
        return new URL(String(ep || '')).host;
      } catch {
        return 'invalid-endpoint';
      }
    };

    return res.json({
      success: true,
      vapid: {
        configured,
        keysPresent,
        subjectValid,
        subjectError: subjectError || null,
        publicKeyPrefix
      },
      subscriptionCount: subs.length,
      subscriptions: subs.map((s) => ({
        host: safeHost(s.endpoint),
        user_agent: s.user_agent || null,
        updated_at: s.updated_at
      }))
    });
  } catch (err) {
    console.error('Notification Debug Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to inspect notification configuration.' });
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
