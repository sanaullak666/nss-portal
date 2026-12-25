const crypto = require('crypto');
const db = require('../config/database');
const EventModel = require('../models/eventModel');
const NotificationModel = require('../models/notificationModel');
const { formatIstParts } = require('../utils/odHelper');
const { sendTelegramNotificationBatch } = require('../utils/telegramService');
const { cacheBumpVersion } = require('../config/redis');
const { bumpSyncVersion } = require('../utils/syncState');

let cachedWebPush = null;
let configuredVapidSignature = null;
let webPushOverride = null;

function setWebPushOverride(impl) {
  webPushOverride = impl || null;
  configuredVapidSignature = null;
}

async function getWebPush() {
  if (webPushOverride) return webPushOverride;
  if (!cachedWebPush) {
    const mod = await import('web-push');
    cachedWebPush = typeof mod.setVapidDetails === 'function' ? mod : mod.default;
  }
  return cachedWebPush;
}

function validateVapidSubject(rawSubject) {
  const value = String(rawSubject || '').trim();
  if (!value) {
    return { valid: false, error: 'VAPID_SUBJECT is empty.' };
  }
  if (!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value) && !/^https:\/\/[^\s]+$/i.test(value)) {
    return {
      valid: false,
      error: `Invalid VAPID_SUBJECT "${value}". Must start with mailto: (e.g. mailto:nss@pondiuni.edu.in) or https://.`
    };
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'mailto:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        error: `Invalid VAPID_SUBJECT protocol "${parsed.protocol}". Use mailto: or https://.`
      };
    }
    return { valid: true, error: null };
  } catch (err) {
    return {
      valid: false,
      error: `Invalid VAPID_SUBJECT URL "${value}": ${err.message}`
    };
  }
}

function safeEndpointHost(endpoint) {
  try {
    return new URL(String(endpoint || '')).host || 'unknown-host';
  } catch {
    return 'invalid-endpoint';
  }
}

function resolveUrgency(payloadObj, options = {}) {
  const explicit = options?.urgency || payloadObj?.urgency;
  if (explicit === 'high' || explicit === 'normal') return explicit;
  const cat = String(payloadObj?.category || '').toLowerCase();
  const tag = String(payloadObj?.tag || '').toLowerCase();
  if (cat === 'attendance') return 'high';
  if (cat === 'od' && (tag.startsWith('od-open') || tag.includes('od-open'))) return 'high';
  return 'normal';
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const hasExplicitSubject = Boolean((process.env.VAPID_SUBJECT || '').trim());
  const subject = hasExplicitSubject
    ? (process.env.VAPID_SUBJECT || '').trim()
    : 'mailto:nss@pondiuni.edu.in';
  const keysPresent = Boolean(publicKey && privateKey);
  const subjectCheck = validateVapidSubject(subject);
  const configured = Boolean(keysPresent && subjectCheck.valid);

  return {
    configured,
    keysPresent,
    subjectValid: subjectCheck.valid,
    subjectError: subjectCheck.error,
    publicKey,
    privateKey,
    subject,
    publicKeyPrefix: publicKey ? publicKey.slice(0, 8) : null
  };
}

let vapidSelfCheckedSig = null;

async function verifyVapidSetup() {
  const cfg = getVapidConfig();
  if (!cfg.keysPresent) {
    return { ok: false, configured: false, reason: 'VAPID keys not set.' };
  }
  if (!cfg.subjectValid) {
    console.error('[VAPID CONFIG ERROR]', cfg.subjectError);
    return { ok: false, configured: false, reason: cfg.subjectError };
  }

  const sig = `${cfg.subject}|${cfg.publicKey}|${cfg.privateKey}`;
  if (vapidSelfCheckedSig === sig) {
    return { ok: true, configured: true };
  }

  try {
    // Check if EC P-256 public/private keypair match locally
    try {
      const ecdh = crypto.createECDH('prime256v1');
      ecdh.setPrivateKey(Buffer.from(cfg.privateKey, 'base64url'));
      const derivedPub = ecdh.getPublicKey();
      const providedPub = Buffer.from(cfg.publicKey, 'base64url');
      if (!derivedPub.equals(providedPub)) {
        const msg = 'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY do not match as a keypair.';
        console.error('[VAPID SELF-CHECK ERROR]', msg);
        return { ok: false, configured: false, reason: msg };
      }
    } catch (keyErr) {
      const msg = `Invalid VAPID EC key format: ${keyErr.message}`;
      console.error('[VAPID SELF-CHECK ERROR]', msg);
      return { ok: false, configured: false, reason: msg };
    }

    const webpush = await getWebPush();
    if (typeof webpush.generateRequestDetails === 'function') {
      const dummyEcdh = crypto.createECDH('prime256v1');
      dummyEcdh.generateKeys();
      webpush.generateRequestDetails(
        {
          endpoint: 'https://fcm.googleapis.com/fcm/send/self-check',
          keys: {
            p256dh: dummyEcdh.getPublicKey().toString('base64url'),
            auth: crypto.randomBytes(16).toString('base64url')
          }
        },
        JSON.stringify({ title: 'self-check' }),
        {
          TTL: 60,
          vapidDetails: {
            subject: cfg.subject,
            publicKey: cfg.publicKey,
            privateKey: cfg.privateKey
          }
        }
      );
    }

    vapidSelfCheckedSig = sig;
    return { ok: true, configured: true };
  } catch (err) {
    console.error('[VAPID SELF-CHECK ERROR]', err?.message || err);
    return { ok: false, configured: false, reason: err?.message || 'VAPID self-check failed.' };
  }
}

async function sendWebPushPayloads(subscriptions, payloadObj, options = {}) {
  const { configured, subjectValid, subjectError, publicKey, privateKey, subject } = getVapidConfig();
  if (!subjectValid) {
    console.error('[WEB PUSH CONFIG ERROR]', subjectError);
    return {
      sent: 0,
      failed: Array.isArray(subscriptions) ? subscriptions.length : 0,
      cleaned: 0,
      errors: [{ status: null, host: null }]
    };
  }
  if (!configured || !Array.isArray(subscriptions) || subscriptions.length === 0) {
    return { sent: 0, failed: 0, cleaned: 0, errors: [] };
  }

  let webpush;
  try {
    webpush = await getWebPush();
    const sig = `${subject}|${publicKey}|${privateKey}`;
    if (configuredVapidSignature !== sig) {
      webpush.setVapidDetails(subject, publicKey, privateKey);
      configuredVapidSignature = sig;
    }
  } catch (setupErr) {
    console.error('[WEB PUSH SETUP ERROR]', setupErr?.message || setupErr);
    return {
      sent: 0,
      failed: subscriptions.length,
      cleaned: 0,
      errors: subscriptions.map((sub) => ({ status: null, host: safeEndpointHost(sub?.endpoint) }))
    };
  }

  const urgency = resolveUrgency(payloadObj, options);
  const payloadStr = JSON.stringify(payloadObj);
  const expiredEndpoints = [];
  const errors = [];
  let sent = 0;
  let failed = 0;

  const BATCH_SIZE = 20;
  for (let i = 0; i < subscriptions.length; i += BATCH_SIZE) {
    const batch = subscriptions.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((sub) =>
        webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth
            }
          },
          payloadStr,
          { TTL: 86400, urgency }
        )
      )
    );

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        sent++;
      } else {
        failed++;
        const code = Number(res.reason?.statusCode) || null;
        const host = safeEndpointHost(batch[idx]?.endpoint);
        const rawBody = res.reason?.body || res.reason?.message || String(res.reason || 'Unknown error');
        const shortBody = String(rawBody).replace(/\s+/g, ' ').slice(0, 160);
        console.error('[WEB PUSH]', code || 'ERR', host, shortBody);
        errors.push({ status: code, host });

        // Delete subscriptions ONLY for permanent gone/missing responses (404 / 410).
        // Preserve subscriptions on 400/401/403/5xx so VAPID or transient issues never wipe user devices.
        if (code === 404 || code === 410) {
          expiredEndpoints.push(batch[idx].endpoint);
        }
      }
    });
  }

  let cleaned = 0;
  if (expiredEndpoints.length > 0) {
    try {
      cleaned = await NotificationModel.deleteSubscriptionsByEndpoints(expiredEndpoints);
    } catch (e) {
      console.error('[WEB PUSH CLEANUP ERROR]', e?.message || e);
    }
  }

  return { sent, failed, cleaned, errors };
}

/**
 * Save persistent in-app notification + send Web Push to all subscribed devices for those users.
 */
async function notifyUsers({
  userIds = [],
  category = 'general',
  title,
  body,
  url = '/',
  dedupKey = null,
  tag = null,
  urgency = null
}) {
  const uniqueUserIds = Array.from(
    new Set((userIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))
  );
  if (uniqueUserIds.length === 0) {
    return {
      savedCount: 0,
      subscriptionsFound: 0,
      push: { sent: 0, failed: 0, cleaned: 0, errors: [] }
    };
  }

  const insertedIds = await NotificationModel.createMany(uniqueUserIds, {
    category,
    title,
    body,
    url,
    dedupKey
  });

  if (insertedIds.length === 0) {
    return {
      savedCount: 0,
      subscriptionsFound: 0,
      push: { sent: 0, failed: 0, cleaned: 0, errors: [] }
    };
  }

  await bumpSyncVersion().catch(() => {});

  const [subs, telegramUsers] = await Promise.all([
    NotificationModel.getSubscriptionsForUserIds(insertedIds),
    NotificationModel.getTelegramLinkedUsers(insertedIds).catch((err) => {
      console.error('[TELEGRAM LOOKUP ERROR]', err?.message || err);
      return [];
    })
  ]);
  const effectiveTag = tag || category;
  const uniqueTag = `${effectiveTag}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const effectiveUrgency = resolveUrgency({ category, tag: effectiveTag }, { urgency });
  const push = await sendWebPushPayloads(
    subs,
    {
      title,
      body,
      url,
      category,
      tag: uniqueTag,
      icon: '/pwa-icons/nss-pu-192.png',
      badge: '/pwa-icons/nss-pu-192.png',
      timestamp: Date.now()
    },
    { urgency: effectiveUrgency }
  );

  let telegram = { sent: 0, failed: 0 };
  if (telegramUsers.length > 0) {
    try {
      const tgRes = await sendTelegramNotificationBatch(telegramUsers, { title, body, url });
      telegram = { sent: tgRes.sent, failed: tgRes.failed };
      if (tgRes.blockedChatIds && tgRes.blockedChatIds.length > 0) {
        await NotificationModel.unlinkTelegramByChatIds(tgRes.blockedChatIds).catch(() => {});
      }
    } catch (tgErr) {
      console.error('[TELEGRAM BATCH ERROR]', tgErr?.message || tgErr);
    }
  }

  return { savedCount: insertedIds.length, subscriptionsFound: subs.length, push, telegram };
}

/**
 * Sync time-based Event & OD Window transitions and dispatch scheduled PWA notifications once each.
 * Uses atomic SQL UPDATE ... WHERE ..._notified_at IS NULL RETURNING so concurrent requests never double-send.
 */
async function dispatchScheduledNotifications() {
  let eventsOpened = 0;
  let eventsLive = 0;
  let odOpened = 0;
  let expiredCleared = 0;

  try {
    expiredCleared = await NotificationModel.purgeExpiredNotifications(48);
  } catch (err) {
    console.error('[PURGE EXPIRED NOTIFICATIONS ERROR]', err.message);
  }

  try {
    await EventModel.syncScheduledStatuses();
  } catch (err) {
    console.error('[SCHEDULE SYNC ERROR]', err.message);
  }

  // 1. Events newly OPEN for volunteer sign-ups
  try {
    const { rows: newlyOpenEvents } = await db.pool.query(
      `UPDATE events
       SET open_notified_at = CURRENT_TIMESTAMP
       WHERE status = 'open' AND open_notified_at IS NULL
       RETURNING id, title, TO_CHAR(event_date, 'YYYY-MM-DD') AS event_date, venue, unit_number, open_notified_at`
    );

    for (const ev of newlyOpenEvents) {
      const volUserIds = await NotificationModel.getActiveVolunteerUserIds(ev.unit_number || null);
      if (volUserIds.length > 0) {
        const cycleStamp = ev.open_notified_at ? new Date(ev.open_notified_at).getTime() : Date.now();
        await notifyUsers({
          userIds: volUserIds,
          category: 'event',
          title: 'Event Open for Sign-Up',
          body: `${ev.title} (${ev.event_date}) at ${ev.venue} is now open. Sign up in Events.`,
          url: '/volunteer/events',
          dedupKey: `event-open-${ev.id}-${cycleStamp}`,
          tag: `event-open-${ev.id}`
        });
      }
      eventsOpened++;
    }
  } catch (err) {
    console.error('[NOTIFY OPEN EVENTS ERROR]', err.message);
  }

  // 2. Events newly LIVE for QR / 6-digit attendance check-in
  try {
    const { rows: newlyLiveEvents } = await db.pool.query(
      `UPDATE events
       SET live_notified_at = CURRENT_TIMESTAMP
       WHERE status = 'live' AND live_notified_at IS NULL
       RETURNING id, title, venue, unit_number, created_by, live_notified_at`
    );

    for (const ev of newlyLiveEvents) {
      const cycleStamp = ev.live_notified_at ? new Date(ev.live_notified_at).getTime() : Date.now();
      const approvedUserIds = await NotificationModel.getApprovedSignupVolunteerUserIds(ev.id);
      if (approvedUserIds.length > 0) {
        await notifyUsers({
          userIds: approvedUserIds,
          category: 'attendance',
          title: 'Event is LIVE — Check In Now',
          body: `${ev.title} (${ev.venue}) is live! Open QR Attendance to scan or enter the 6-digit code.`,
          url: '/volunteer/checkin',
          dedupKey: `event-live-vol-${ev.id}-${cycleStamp}`,
          tag: `event-live-${ev.id}`
        });
      }

      const leaderIds = ev.unit_number
        ? await NotificationModel.getUnitLeaderUserIds(ev.unit_number)
        : await NotificationModel.getAdminUserIds();
      const staffIds = Array.from(new Set([...leaderIds, ...(ev.created_by ? [ev.created_by] : [])]));
      if (staffIds.length > 0) {
        const staffPath = ev.unit_number ? `/coordinator/events/${ev.id}/live` : `/admin/events/${ev.id}/live`;
        await notifyUsers({
          userIds: staffIds,
          category: 'attendance',
          title: 'Event Attendance Session Live',
          body: `${ev.title} is now LIVE. Live QR & 6-digit attendance check-in is active.`,
          url: staffPath,
          dedupKey: `event-live-staff-${ev.id}-${cycleStamp}`,
          tag: `event-live-staff-${ev.id}`
        });
      }
      eventsLive++;
    }
  } catch (err) {
    console.error('[NOTIFY LIVE EVENTS ERROR]', err.message);
  }

  // 3. OD Application Windows newly OPEN (notify ALL active volunteers in unit/university, showing event name & PRESENT attendance eligibility)
  try {
    const { rows: newlyOpenOd } = await db.pool.query(
      `UPDATE od_windows w
       SET open_notified_at = CURRENT_TIMESTAMP
       FROM events e
       WHERE w.event_id = e.id
         AND w.status IN ('scheduled', 'open')
         AND w.opening_at <= CURRENT_TIMESTAMP
         AND w.closing_at > CURRENT_TIMESTAMP
         AND w.open_notified_at IS NULL
       RETURNING w.id, w.event_id, w.closing_at, w.open_notified_at, e.title AS event_title, e.unit_number AS event_unit_number`
    );

    for (const win of newlyOpenOd) {
      const targetUserIds = await NotificationModel.getActiveVolunteerUserIds(
        win.event_unit_number || null
      );
      if (targetUserIds.length > 0) {
        const closeDisplay = formatIstParts(win.closing_at).display;
        const cycleStamp = win.open_notified_at ? new Date(win.open_notified_at).getTime() : Date.now();
        await notifyUsers({
          userIds: targetUserIds,
          category: 'od',
          title: `On-Duty (OD) Open: ${win.event_title}`.slice(0, 180),
          body: `OD application is now open for "${win.event_title}". Volunteers who have verified PRESENT attendance for "${win.event_title}" can apply before ${closeDisplay}.`,
          url: '/volunteer/od',
          dedupKey: `od-open-${win.id}-${cycleStamp}`,
          tag: `od-open-${win.id}`
        });
      }
      odOpened++;
    }
  } catch (err) {
    console.error('[NOTIFY OPEN OD WINDOWS ERROR]', err.message);
  }

  if (eventsOpened > 0 || eventsLive > 0 || odOpened > 0 || expiredCleared > 0) {
    await Promise.allSettled([
      cacheBumpVersion('events'),
      cacheBumpVersion('cal'),
      cacheBumpVersion('dash')
    ]);
    await bumpSyncVersion().catch(() => {});
  }

  return { eventsOpened, eventsLive, odOpened, expiredCleared };
}

module.exports = {
  getVapidConfig,
  validateVapidSubject,
  verifyVapidSetup,
  sendWebPushPayloads,
  notifyUsers,
  dispatchScheduledNotifications,
  setWebPushOverride
};
