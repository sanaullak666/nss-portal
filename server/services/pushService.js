const db = require('../config/database');
const EventModel = require('../models/eventModel');
const NotificationModel = require('../models/notificationModel');
const { formatIstParts } = require('../utils/odHelper');

let cachedWebPush = null;
let configuredVapidSignature = null;

async function getWebPush() {
  if (!cachedWebPush) {
    const mod = await import('web-push');
    cachedWebPush = typeof mod.setVapidDetails === 'function' ? mod : mod.default;
  }
  return cachedWebPush;
}

function getVapidConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || '').trim() || 'mailto:nss@pondiuni.edu.in';
  const configured = Boolean(publicKey && privateKey);

  return { configured, publicKey, privateKey, subject };
}

async function sendWebPushPayloads(subscriptions, payloadObj) {
  const { configured, publicKey, privateKey, subject } = getVapidConfig();
  if (!configured || !Array.isArray(subscriptions) || subscriptions.length === 0) {
    return { sent: 0, failed: 0, cleaned: 0 };
  }

  const webpush = await getWebPush();
  const sig = `${subject}|${publicKey}|${privateKey}`;
  if (configuredVapidSignature !== sig) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    configuredVapidSignature = sig;
  }

  const payloadStr = JSON.stringify(payloadObj);
  const expiredEndpoints = [];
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
          { TTL: 86400 }
        )
      )
    );

    results.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        sent++;
      } else {
        failed++;
        const code = res.reason?.statusCode;
        if ([400, 401, 403, 404, 410].includes(code)) {
          expiredEndpoints.push(batch[idx].endpoint);
        } else {
          console.error('[WEB PUSH ERROR]', code || '', res.reason?.message || res.reason);
        }
      }
    });
  }

  let cleaned = 0;
  if (expiredEndpoints.length > 0) {
    try {
      cleaned = await NotificationModel.deleteSubscriptionsByEndpoints(expiredEndpoints);
    } catch (e) {}
  }

  return { sent, failed, cleaned };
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
  tag = null
}) {
  const uniqueUserIds = Array.from(
    new Set((userIds || []).map(Number).filter((n) => Number.isInteger(n) && n > 0))
  );
  if (uniqueUserIds.length === 0) return { savedCount: 0, push: { sent: 0, failed: 0, cleaned: 0 } };

  const insertedIds = await NotificationModel.createMany(uniqueUserIds, {
    category,
    title,
    body,
    url,
    dedupKey
  });

  if (insertedIds.length === 0) {
    return { savedCount: 0, push: { sent: 0, failed: 0, cleaned: 0 } };
  }

  const subs = await NotificationModel.getSubscriptionsForUserIds(insertedIds);
  const uniqueTag = `${tag || category}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const push = await sendWebPushPayloads(subs, {
    title,
    body,
    url,
    category,
    tag: uniqueTag,
    icon: '/pwa-icons/nss-pu-192.png',
    badge: '/pwa-icons/nss-pu-192.png',
    timestamp: Date.now()
  });

  return { savedCount: insertedIds.length, push };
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

  return { eventsOpened, eventsLive, odOpened, expiredCleared };
}

module.exports = {
  getVapidConfig,
  notifyUsers,
  dispatchScheduledNotifications
};
