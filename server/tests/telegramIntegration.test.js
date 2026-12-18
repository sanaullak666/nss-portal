require('../config/env').validateEnv({ requireSessionSecret: false, requireAadhaarKey: true });
const assert = require('assert');
const crypto = require('crypto');
const db = require('../config/database');
const NotificationModel = require('../models/notificationModel');
const notificationsController = require('../controllers/notificationsController');
const { notifyUsers } = require('../services/pushService');
const { encryptAadhaar, hashAadhaar, getAadhaarLast4 } = require('../utils/crypto');
const {
  createTelegramLinkToken,
  verifyTelegramLinkToken,
  createTelegramDeepLink,
  getTelegramWebhookSecret,
  sendTelegramLoginOtp,
  setTelegramCommands,
  setTelegramFetchOverride
} = require('../utils/telegramService');

async function runTests() {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevUsername = process.env.TELEGRAM_BOT_USERNAME;
  const prevWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const prevSessionSecret = process.env.SESSION_SECRET;

  process.env.TELEGRAM_BOT_TOKEN = '999999:TEST_TELEGRAM_BOT_TOKEN';
  process.env.TELEGRAM_BOT_USERNAME = 'PU_NSS_Bot';
  process.env.TELEGRAM_WEBHOOK_SECRET = 'test_webhook_secret_123';
  if (!process.env.SESSION_SECRET) {
    process.env.SESSION_SECRET = 'test_session_secret_for_unit_tests';
  }

  const createdUserIds = [];
  const createdRegIds = [];
  const telegramCalls = [];

  try {
    setTelegramFetchOverride(async (url, opts) => {
      let body = {};
      if (opts?.body instanceof FormData) {
        for (const [k, v] of opts.body.entries()) {
          if (v && typeof v === 'object' && typeof v.arrayBuffer === 'function') {
            body[k] = {
              filename: v.name || 'file',
              size: v.size,
              type: v.type
            };
          } else {
            body[k] = v;
          }
        }
      } else if (opts?.body) {
        body = JSON.parse(opts.body);
      }
      telegramCalls.push({ url, body });
      if (String(body.chat_id) === '999000403') {
        return {
          ok: false,
          status: 403,
          async json() {
            return { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' };
          }
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return { ok: true, result: { message_id: 42, document: { file_id: 'mock_file_id_123' } } };
        }
      };
    });

    const unique = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const [uIns] = await db.query(
      `INSERT INTO users (name, email, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, 'hash', 'admin', NULL, 'active', FALSE)`,
      [`Test TG Admin ${unique}`, `tg_admin_${unique}@example.com`]
    );
    const userId = uIns.insertId;
    createdUserIds.push(userId);

    // 1. Deep-link token generation & verification (including underscore-safe check)
    const token = createTelegramLinkToken(userId);
    assert(token.length <= 64 && /^[A-Za-z0-9_-]+$/.test(token), 'Token must obey Telegram /start payload format');
    assert.strictEqual(token.split('_').length, 3, 'New hex token must never embed underscore delimiters');
    const verified = verifyTelegramLinkToken(token);
    assert.strictEqual(verified.valid, true);
    assert.strictEqual(verified.userId, userId);

    // Ensure multiple timestamps never fail with Malformed token, and legacy base64url with '_' also verifies
    const keyForTest = (process.env.TELEGRAM_LINK_SECRET || process.env.SESSION_SECRET || process.env.TELEGRAM_BOT_TOKEN).trim();
    let testedLegacyUnderscore = false;
    for (let offset = 0; offset < 300; offset++) {
      const now = Date.now() + offset * 1000;
      const t = createTelegramLinkToken(userId, now);
      assert.strictEqual(verifyTelegramLinkToken(t, now).valid, true);
      if (!testedLegacyUnderscore) {
        const expSec = Math.floor(now / 1000) + 15 * 60;
        const legacySig = crypto.createHmac('sha256', keyForTest).update(`${userId}_${expSec}`).digest('base64url').slice(0, 22);
        if (legacySig.includes('_')) {
          const legacyToken = `${userId}_${expSec}_${legacySig}`;
          assert.strictEqual(verifyTelegramLinkToken(legacyToken, now).valid, true, 'Legacy base64url token containing _ must verify cleanly');
          testedLegacyUnderscore = true;
        }
      }
    }
    assert(testedLegacyUnderscore, 'Should exercise legacy base64url token containing underscore');

    const badCheck = verifyTelegramLinkToken(`${userId}_9999999999_tampered`);
    assert.strictEqual(badCheck.valid, false);

    const deepLink = createTelegramDeepLink(userId);
    assert(deepLink.startsWith('https://t.me/PU_NSS_Bot?start='), 'Deep link must point to configured bot');

    // 2. Webhook secret check (403 on bad secret)
    let forbiddenStatus = null;
    await notificationsController.handleTelegramWebhook(
      { get: () => 'wrong-secret', body: { message: { chat: { id: 12345 }, text: `/start ${token}` } } },
      { status: (s) => ({ json: () => { forbiddenStatus = s; } }), json: () => {} }
    );
    assert.strictEqual(forbiddenStatus, 403, 'Webhook must reject invalid secret token');

    // 3. Webhook /start <token> links user and replies cleanly
    let webhookResp = null;
    await notificationsController.handleTelegramWebhook(
      {
        get: (h) => (h.toLowerCase() === 'x-telegram-bot-api-secret-token' ? getTelegramWebhookSecret() : ''),
        body: {
          message: {
            chat: { id: 777123456, username: 'nss_test_user' },
            from: { username: 'nss_test_user' },
            text: `/start ${token}`
          }
        }
      },
      { status: () => ({ json: () => {} }), json: (p) => { webhookResp = p; } }
    );
    assert.strictEqual(webhookResp?.ok, true);

    const tgStatus = await NotificationModel.getTelegramStatusForUser(userId);
    assert.strictEqual(tgStatus.linked, true);
    assert.strictEqual(String(tgStatus.chatId), '777123456');
    assert.strictEqual(tgStatus.telegramUsername, 'nss_test_user');
    assert(telegramCalls.some((c) => c.body.chat_id === '777123456' && c.body.text.includes('Connected to NSS PU Portal')));

    // 4. notifyUsers dispatches to Telegram alongside notification inbox
    telegramCalls.length = 0;
    const notifRes = await notifyUsers({
      userIds: [userId],
      category: 'od',
      title: 'OD Window Open',
      body: 'NSS Camp 1 OD window is open.',
      url: '/volunteer/od',
      tag: `od-open-test-${unique}`
    });
    assert.strictEqual(notifRes.savedCount, 1);
    assert.strictEqual(notifRes.telegram.sent, 1);
    assert(telegramCalls.some((c) => c.body.text.includes('OD Window Open') && c.body.reply_markup?.inline_keyboard?.[0]?.[0]?.url?.includes('/volunteer/od')));

    // 5. Login OTP via Telegram
    telegramCalls.length = 0;
    const otpRes = await sendTelegramLoginOtp(tgStatus.chatId, '654321', 'Dr. Admin');
    assert.strictEqual(otpRes.ok, true);
    assert(telegramCalls[0].body.text.includes('<code>654321</code>'));

    // 6. Bot blocked (403) automatically unlinks chat_id so future sends stay clean
    await NotificationModel.linkTelegramChat(userId, { chatId: 999000403, username: 'blocked_user' });
    await notifyUsers({
      userIds: [userId],
      category: 'announcement',
      title: 'Notice',
      body: 'Blocked bot test',
      url: '/'
    });
    const afterBlocked = await NotificationModel.getTelegramStatusForUser(userId);
    assert.strictEqual(afterBlocked.linked, false, '403 blocked chat must auto-unlink telegram_chat_id');

    // 7. Admin /report command & volunteer commands + PDF document downloads (/slip, /certificates, callback_query)
    await NotificationModel.linkTelegramChat(userId, { chatId: 777123456, username: 'nss_test_user' });
    telegramCalls.length = 0;
    await notificationsController.handleTelegramWebhook(
      {
        get: (h) => (h.toLowerCase() === 'x-telegram-bot-api-secret-token' ? getTelegramWebhookSecret() : ''),
        body: { message: { chat: { id: 777123456 }, text: '/report' } }
      },
      { status: () => ({ json: () => {} }), json: () => {} }
    );
    assert(
      telegramCalls.some((c) => c.body.text?.includes('Live NSS Report') && c.body.text?.includes('Overall Attendance:')),
      'Admin /report must return live NSS summary'
    );

    // Create a linked volunteer with registration + issued completion certificate
    const [volUserIns] = await db.query(
      `INSERT INTO users (name, email, password_hash, role, unit_number, status, must_change_password)
       VALUES (?, ?, 'hash', 'volunteer', 'UNIT 1', 'active', FALSE)`,
      [`Test TG Vol ${unique}`, `tg_vol_${unique}@example.com`]
    );
    const volUserId = volUserIns.insertId;
    createdUserIds.push(volUserId);

    const aadhaar = String(Math.floor(200000000000 + Math.random() * 700000000000));
    const regCode = `PUNSS-TG-${unique}`;
    const [regIns] = await db.query(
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
        regCode,
        `Test TG Vol ${unique}`,
        `REGTG${unique}`,
        `tg_vol_${unique}@example.com`,
        encryptAadhaar(aadhaar),
        hashAadhaar(aadhaar),
        getAadhaarLast4(aadhaar)
      ]
    );
    createdRegIds.push(regIns.insertId);

    const [volIns] = await db.query(
      `INSERT INTO volunteers (user_id, registration_id, unit_number, department, year_of_study, status)
       VALUES (?, ?, 'UNIT 1', 'Computer Science', 'I Year', 'active')`,
      [volUserId, regIns.insertId]
    );
    const volunteerId = volIns.insertId;

    const certCode = `PUNSS-CMP-TG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [certIns] = await db.query(
      `INSERT INTO certificates (volunteer_id, event_id, type, verification_code)
       VALUES (?, NULL, 'completion', ?)`,
      [volunteerId, certCode]
    );
    const certId = certIns.insertId;

    const volChatId = 777654321;
    await NotificationModel.linkTelegramChat(volUserId, { chatId: volChatId, username: 'tg_vol_user' });

    const callWebhook = (body) =>
      notificationsController.handleTelegramWebhook(
        {
          protocol: 'https',
          get: (h) => {
            const k = h.toLowerCase();
            if (k === 'x-telegram-bot-api-secret-token') return getTelegramWebhookSecret();
            if (k === 'host') return 'nssportalpu.vercel.app';
            return '';
          },
          body
        },
        { status: () => ({ json: () => {} }), json: () => {} }
      );

    // Volunteer /report should be restricted
    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/report' } });
    assert(telegramCalls.some((c) => c.body.text?.includes('Access restricted')), 'Volunteer must not access /report');

    // Volunteer /attendance, /events, /od
    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/attendance' } });
    assert(telegramCalls.some((c) => c.body.text?.includes('My NSS Attendance Summary')));

    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/events' } });
    assert(telegramCalls.some((c) => c.body.text?.includes('Open & Upcoming NSS Events') || c.body.text?.includes('Upcoming & Open NSS Events')));

    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/od' } });
    assert(telegramCalls.some((c) => c.body.text?.includes('My On-Duty (OD) Status')));

    // Volunteer /certificates -> lists cert + PDF button
    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/certificates' } });
    assert(
      telegramCalls.some(
        (c) =>
          c.body.text?.includes(certCode) &&
          c.body.reply_markup?.inline_keyboard?.some((row) =>
            row.some((btn) => btn.callback_data === `cert_${certId}`)
          )
      ),
      '/certificates must list certificate with inline PDF download button'
    );

    // Tapping cert_<id> callback sends actual PDF document via sendDocument
    telegramCalls.length = 0;
    await callWebhook({
      callback_query: {
        id: 'cq_cert_1',
        data: `cert_${certId}`,
        message: { chat: { id: volChatId } }
      }
    });
    assert(telegramCalls.some((c) => c.url.includes('/answerCallbackQuery') && c.body.callback_query_id === 'cq_cert_1'));
    assert(telegramCalls.some((c) => c.url.includes('/sendChatAction') && c.body.action === 'upload_document'));
    const certDocCall = telegramCalls.find((c) => c.url.includes('/sendDocument'));
    assert(
      certDocCall && certDocCall.body.document?.filename === `NSS_Certificate_${certCode}.pdf` && certDocCall.body.document?.size > 1000,
      'Certificate callback must send generated PDF buffer via sendDocument'
    );

    // Cross-user IDOR protection: admin chat cannot download volunteer's cert via cert_<id>
    telegramCalls.length = 0;
    await callWebhook({
      callback_query: {
        id: 'cq_idor_1',
        data: `cert_${certId}`,
        message: { chat: { id: 777123456 } }
      }
    });
    assert(
      !telegramCalls.some((c) => c.url.includes('/sendDocument')),
      'Another user chat must never receive someone else certificate PDF'
    );
    assert(
      telegramCalls.some((c) => c.body.text?.includes('Access denied')),
      'Unauthorized cert callback must receive Access denied'
    );

    // Volunteer /slip sends registration slip PDF via sendDocument
    telegramCalls.length = 0;
    await callWebhook({ message: { chat: { id: volChatId }, text: '/slip' } });
    const slipDocCall = telegramCalls.find((c) => c.url.includes('/sendDocument'));
    assert(
      slipDocCall && slipDocCall.body.document?.filename === `NSS_Registration_${regCode}.pdf` && slipDocCall.body.document?.size > 1000,
      '/slip must send registration slip PDF buffer via sendDocument'
    );

    // setMyCommands test
    telegramCalls.length = 0;
    await setTelegramCommands();
    assert(telegramCalls.some((c) => c.url.includes('/setMyCommands') && Array.isArray(c.body.commands) && c.body.commands.length >= 6));

    // 8. Webhook /stop unlinks chat cleanly
    await NotificationModel.linkTelegramChat(userId, { chatId: 777123456, username: 'nss_test_user' });
    await notificationsController.handleTelegramWebhook(
      {
        get: (h) => (h.toLowerCase() === 'x-telegram-bot-api-secret-token' ? getTelegramWebhookSecret() : ''),
        body: { message: { chat: { id: 777123456 }, text: '/stop' } }
      },
      { status: () => ({ json: () => {} }), json: () => {} }
    );
    const afterStop = await NotificationModel.getTelegramStatusForUser(userId);
    assert.strictEqual(afterStop.linked, false);

    console.log('ALL TELEGRAM INTEGRATION TESTS PASSED SUCCESSFULLY!');
  } finally {
    setTelegramFetchOverride(null);
    process.env.TELEGRAM_BOT_TOKEN = prevToken;
    process.env.TELEGRAM_BOT_USERNAME = prevUsername;
    process.env.TELEGRAM_WEBHOOK_SECRET = prevWebhookSecret;
    process.env.SESSION_SECRET = prevSessionSecret;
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
  console.error('TELEGRAM TEST FAILED:', err);
  try {
    await db.pool.end();
  } catch {}
  process.exit(1);
});
