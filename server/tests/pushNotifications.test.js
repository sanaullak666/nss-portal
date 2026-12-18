require('../config/env').validateEnv({ requireSessionSecret: false, requireAadhaarKey: true });
const assert = require('assert');
const crypto = require('crypto');
const db = require('../config/database');
const NotificationModel = require('../models/notificationModel');
const {
  notifyUsers,
  dispatchScheduledNotifications,
  getVapidConfig,
  verifyVapidSetup,
  sendWebPushPayloads,
  setWebPushOverride
} = require('../services/pushService');
const notificationsController = require('../controllers/notificationsController');
const { encryptAadhaar, hashAadhaar, getAadhaarLast4 } = require('../utils/crypto');

async function runTests() {
  const createdUserIds = [];
  const createdRegIds = [];
  const createdEventIds = [];

  const wpMod = await import('web-push');
  const webpush = typeof wpMod.generateVAPIDKeys === 'function' ? wpMod : wpMod.default;
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = 'mailto:nss-test@pondiuni.edu.in';

  try {
    const cfg = getVapidConfig();
    assert.strictEqual(cfg.configured, true, 'VAPID should be marked configured when keys are present');
    assert.strictEqual(cfg.publicKey, keys.publicKey);

    const unique = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const [uIns] = await db.query(
      `INSERT INTO users (name, email, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, 'hash', 'volunteer', 'UNIT 1', 'active', FALSE)`,
      [`Test Push Vol ${unique}`, `push_vol_${unique}@example.com`]
    );
    const userId = uIns.insertId;
    createdUserIds.push(userId);

    const aadhaar = String(Math.floor(200000000000 + Math.random() * 700000000000));
    const [rIns] = await db.query(
      `INSERT INTO registrations (
        registration_id, unit_number, department, course, year_of_study,
        applicant_name, univ_reg_no, email, contact_number, gender, dob, age,
        blood_group, aadhaar_number, aadhaar_hash, aadhaar_last4,
        native_state, present_address, permanent_address, is_same_address,
        languages_spoken, is_previous_volunteer, declaration_accepted, status
      ) VALUES (?, 'UNIT 1', 'Computer Science', 'MCA', 'I Year', ?, ?, ?, '9876543210',
        'Male', '2003-01-01', 23, 'O+', ?, ?, ?, 'Puducherry', 'Hostel', 'Home', 1,
        '["English"]', 'No', 1, 'Selected')`,
      [
        `PUNSS-TEST-${unique}`,
        `Test Push Vol ${unique}`,
        `REG${unique}`,
        `push_vol_${unique}@example.com`,
        encryptAadhaar(aadhaar),
        hashAadhaar(aadhaar),
        getAadhaarLast4(aadhaar)
      ]
    );
    createdRegIds.push(rIns.insertId);

    const [vIns] = await db.query(
      `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, status)
       VALUES (?, ?, 'UNIT 1', 'Computer Science', 'I Year', 'active')`,
      [userId, rIns.insertId]
    );
    const volunteerId = vIns.insertId;

    // 1. Subscription upsert & lookup
    const endpoint = `https://example.invalid/push/${unique}`;
    const subId = await NotificationModel.upsertSubscription({
      userId,
      endpoint,
      p256dh: 'test-p256dh',
      auth: 'test-auth',
      userAgent: 'TestAgent/1.0'
    });
    assert(subId > 0, 'Subscription should be saved');

    const subs = await NotificationModel.getSubscriptionsForUserIds([userId]);
    assert.strictEqual(subs.length, 1);
    assert.strictEqual(subs[0].endpoint, endpoint);

    // 2. Notification creation + dedupKey idempotency
    const first = await notifyUsers({
      userIds: [userId],
      category: 'od',
      title: 'OD Approved',
      body: 'Your OD was approved.',
      url: '/volunteer/od',
      dedupKey: `dedup-${unique}`
    });
    assert.strictEqual(first.savedCount, 1);

    const second = await notifyUsers({
      userIds: [userId],
      category: 'od',
      title: 'OD Approved',
      body: 'Duplicate should be ignored.',
      url: '/volunteer/od',
      dedupKey: `dedup-${unique}`
    });
    assert.strictEqual(second.savedCount, 0, 'Duplicate dedupKey must not insert or push twice');

    // 3. Unread / Read lifecycle
    let unread = await NotificationModel.getUnreadCount(userId);
    assert.strictEqual(unread, 1);
    const list = await NotificationModel.listForUser(userId, 10);
    assert.strictEqual(list.length, 1);
    await NotificationModel.markRead(userId, list[0].id);
    unread = await NotificationModel.getUnreadCount(userId);
    assert.strictEqual(unread, 0);

    // 4. Scheduled dispatch for newly open event + open OD window
    const [eIns] = await db.query(
      `INSERT INTO events (title, description, event_date, start_time, end_time, venue, hours_credit, unit_number, qr_secret, status, created_by)
       VALUES (?, 'Push Test Event', '2099-05-01', '09:00', '12:00', 'Main Hall', 3, 'UNIT 1', 'test_secret', 'open', ?)`,
      [`__TEST_PUSH_EVENT_${unique}`, userId]
    );
    const eventId = eIns.insertId;
    createdEventIds.push(eventId);

    const [attIns] = await db.query(
      `INSERT INTO attendance (event_id, volunteer_id, method, verified) VALUES (?, ?, 'manual', TRUE)`,
      [eventId, volunteerId]
    );
    assert(attIns.insertId > 0);

    await db.query(
      `INSERT INTO od_windows (event_id, opening_at, closing_at, instructions, status, created_by)
       VALUES (?, CURRENT_TIMESTAMP - INTERVAL '5 minutes', CURRENT_TIMESTAMP + INTERVAL '2 hours', 'Test OD', 'open', ?)`,
      [eventId, userId]
    );

    const dispatch1 = await dispatchScheduledNotifications();
    assert(dispatch1.eventsOpened >= 1, 'Open event should be claimed & notified');
    assert(dispatch1.odOpened >= 1, 'Open OD window should be claimed & notified');

    const afterList = await NotificationModel.listForUser(userId, 20);
    assert(
      afterList.some((n) => n.category === 'event' && n.title === 'Event Open for Sign-Up'),
      'Volunteer must receive Event Open notification'
    );
    assert(
      afterList.some(
        (n) =>
          n.category === 'od' &&
          n.title.includes('On-Duty (OD) Open') &&
          n.body.includes(`__TEST_PUSH_EVENT_${unique}`) &&
          n.body.includes('verified PRESENT attendance')
      ),
      'Active volunteers must receive OD Open notification with event name & attendance eligibility details'
    );

    const dispatch2 = await dispatchScheduledNotifications();
    const afterList2 = await NotificationModel.listForUser(userId, 20);
    assert.strictEqual(
      afterList2.length,
      afterList.length,
      `Repeated scheduled dispatch must not duplicate notifications (got ${afterList2.length} vs ${afterList.length}, stats=${JSON.stringify(dispatch2)})`
    );

    // 5. Verify >48h notifications are hidden immediately and purged from DB
    await db.query(
      `INSERT INTO notifications (user_id, category, title, body, url, is_read, created_at)
       VALUES (?, 'general', 'Old Notification', 'Should expire after 48h', '/', FALSE, CURRENT_TIMESTAMP - INTERVAL '49 hours')`,
      [userId]
    );
    const listBeforePurge = await NotificationModel.listForUser(userId, 50);
    assert(
      !listBeforePurge.some((n) => n.title === 'Old Notification'),
      'Notifications older than 48 hours must not be returned by listForUser'
    );
    const dispatch3 = await dispatchScheduledNotifications();
    assert(dispatch3.expiredCleared >= 1, 'dispatchScheduledNotifications must purge >48h notifications');
    const [remainingOld] = await db.query(
      `SELECT id FROM notifications WHERE user_id = ? AND title = 'Old Notification'`,
      [userId]
    );
    assert.strictEqual(remainingOld.length, 0, 'Expired >48h notification row must be deleted from DB');

    await NotificationModel.deleteSubscriptionByEndpoint(userId, endpoint);

    // 6. Mocked web-push: 404/410 delete, 401/403/500 preserve + log + errors, urgency header checks
    const err404Ep = `https://fcm.googleapis.com/fcm/send/404_${unique}`;
    const err410Ep = `https://web.push.apple.com/410_${unique}`;
    const err401Ep = `https://fcm.googleapis.com/fcm/send/401_${unique}`;
    const err403Ep = `https://web.push.apple.com/403_${unique}`;
    const err500Ep = `https://updates.push.services.mozilla.com/500_${unique}`;

    for (const ep of [err404Ep, err410Ep, err401Ep, err403Ep, err500Ep]) {
      await NotificationModel.upsertSubscription({
        userId,
        endpoint: ep,
        p256dh: 'mock-p256dh',
        auth: 'mock-auth',
        userAgent: 'MockUA/1.0'
      });
    }

    const capturedSendOptions = [];
    const loggedConsoleErrors = [];
    const origConsoleError = console.error;
    console.error = (...args) => {
      loggedConsoleErrors.push(args.map((a) => String(a)).join(' '));
    };

    try {
      setWebPushOverride({
        setVapidDetails() {},
        generateRequestDetails() {
          return { headers: { Authorization: 'vapid t=mock' } };
        },
        async sendNotification(sub, _payload, opts) {
          capturedSendOptions.push({ endpoint: sub.endpoint, opts });
          if (sub.endpoint === err404Ep) {
            const err = new Error('Not Found');
            err.statusCode = 404;
            err.body = 'subscription missing';
            throw err;
          }
          if (sub.endpoint === err410Ep) {
            const err = new Error('Gone');
            err.statusCode = 410;
            err.body = 'subscription expired';
            throw err;
          }
          if (sub.endpoint === err401Ep) {
            const err = new Error('Unauthorized');
            err.statusCode = 401;
            err.body = 'bad vapid jwt';
            throw err;
          }
          if (sub.endpoint === err403Ep) {
            const err = new Error('Forbidden');
            err.statusCode = 403;
            err.body = 'vapid key mismatch';
            throw err;
          }
          if (sub.endpoint === err500Ep) {
            const err = new Error('Internal Server Error');
            err.statusCode = 500;
            err.body = 'upstream down';
            throw err;
          }
          return { statusCode: 201 };
        }
      });

      const allUserSubs = await NotificationModel.getSubscriptionsForUserIds([userId]);
      assert.strictEqual(allUserSubs.length, 5);

      // Attendance live push -> urgency: 'high'
      const pushRes = await sendWebPushPayloads(allUserSubs, {
        title: 'Event Live',
        body: 'Attend now',
        category: 'attendance',
        tag: `event-live-${unique}`
      });
      assert.strictEqual(pushRes.sent, 0);
      assert.strictEqual(pushRes.failed, 5);
      assert.strictEqual(pushRes.cleaned, 2, 'Only 404 and 410 subscriptions should be deleted');
      assert.strictEqual(pushRes.errors.length, 5);
      assert(pushRes.errors.some((e) => e.status === 401 && e.host === 'fcm.googleapis.com'));
      assert(pushRes.errors.some((e) => e.status === 403 && e.host === 'web.push.apple.com'));
      assert(pushRes.errors.some((e) => e.status === 500 && e.host === 'updates.push.services.mozilla.com'));
      assert(loggedConsoleErrors.some((line) => line.includes('[WEB PUSH]') && line.includes('401')));
      assert(loggedConsoleErrors.some((line) => line.includes('[WEB PUSH]') && line.includes('403')));
      assert(loggedConsoleErrors.some((line) => line.includes('[WEB PUSH]') && line.includes('500')));

      assert(
        capturedSendOptions.every((c) => c.opts.TTL === 86400 && c.opts.urgency === 'high'),
        'Live/attendance pushes must set TTL=86400 and urgency="high"'
      );

      // Confirm 401, 403, 500 subscriptions are still stored in DB
      const remainingSubs = await NotificationModel.getSubscriptionsForUserIds([userId]);
      assert.strictEqual(remainingSubs.length, 3, '401, 403, and 500 subscriptions must NOT be deleted');
      const remainingEndpoints = remainingSubs.map((s) => s.endpoint);
      assert(remainingEndpoints.includes(err401Ep));
      assert(remainingEndpoints.includes(err403Ep));
      assert(remainingEndpoints.includes(err500Ep));

      // OD-open urgency = 'high', normal announcement/general urgency = 'normal'
      capturedSendOptions.length = 0;
      await sendWebPushPayloads(remainingSubs, {
        title: 'OD Open',
        body: 'Apply now',
        category: 'od',
        tag: `od-open-1`
      });
      assert(
        capturedSendOptions.every((c) => c.opts.urgency === 'high' && c.opts.TTL === 86400),
        'OD-open pushes must use urgency="high"'
      );

      capturedSendOptions.length = 0;
      await sendWebPushPayloads(remainingSubs, {
        title: 'Notice',
        body: 'General update',
        category: 'announcement',
        tag: 'announcement-1'
      });
      assert(
        capturedSendOptions.every((c) => c.opts.urgency === 'normal' && c.opts.TTL === 86400),
        'Non-urgent category pushes must use urgency="normal"'
      );

      // 7. sendTestNotification truthful reporting & /api/notifications/debug safety
      let testJson = null;
      await notificationsController.sendTestNotification(
        { user: { id: userId, role: 'volunteer' } },
        { status: () => ({ json: (p) => (testJson = p) }), json: (p) => (testJson = p) }
      );
      assert.strictEqual(testJson.sent, 0);
      assert.strictEqual(testJson.failed, 3);
      assert.strictEqual(testJson.subscriptionsFound, 3);
      assert(
        testJson.message.includes('rejected') && !testJson.message.includes('no active browser/PWA'),
        `Expected rejection message when subscriptions exist, got: ${testJson.message}`
      );

      let debugJson = null;
      await notificationsController.getDebugStatus(
        { user: { id: userId } },
        { status: () => ({ json: (p) => (debugJson = p) }), json: (p) => (debugJson = p) }
      );
      assert.strictEqual(debugJson.vapid.configured, true);
      assert.strictEqual(debugJson.vapid.subjectValid, true);
      assert.strictEqual(debugJson.vapid.publicKeyPrefix, keys.publicKey.slice(0, 8));
      assert.strictEqual(debugJson.subscriptionCount, 3);
      assert(!('privateKey' in debugJson.vapid) && !('p256dh' in debugJson.subscriptions[0]));

      // 8. Invalid VAPID_SUBJECT detection
      const prevSubject = process.env.VAPID_SUBJECT;
      process.env.VAPID_SUBJECT = 'nss-no-mailto@pondiuni.edu.in';
      const invalidCfg = getVapidConfig();
      assert.strictEqual(invalidCfg.subjectValid, false);
      assert.strictEqual(invalidCfg.configured, false);
      assert(invalidCfg.subjectError && invalidCfg.subjectError.includes('mailto:'));
      const selfCheck = await verifyVapidSetup();
      assert.strictEqual(selfCheck.ok, false);
      assert(selfCheck.reason.includes('mailto:'));
      process.env.VAPID_SUBJECT = prevSubject;
    } finally {
      console.error = origConsoleError;
      setWebPushOverride(null);
      await NotificationModel.deleteSubscriptionsByEndpoints([err404Ep, err410Ep, err401Ep, err403Ep, err500Ep]);
    }

    console.log('ALL PUSH NOTIFICATION TESTS PASSED SUCCESSFULLY!');
  } finally {
    for (const eid of createdEventIds) {
      await db.query('DELETE FROM events WHERE id = ?', [eid]);
    }
    for (const uid of createdUserIds) {
      await db.query('DELETE FROM users WHERE id = ?', [uid]);
    }
    for (const rid of createdRegIds) {
      await db.query('DELETE FROM registrations WHERE id = ?', [rid]);
    }
    await db.pool.end();
  }
}

runTests().catch(async (err) => {
  console.error('PUSH NOTIFICATION TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch (e) {}
  process.exit(1);
});
