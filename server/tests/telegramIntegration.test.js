require('../config/env').validateEnv({ requireSessionSecret: false, requireAadhaarKey: true });
const assert = require('assert');
const crypto = require('crypto');
const db = require('../config/database');
const NotificationModel = require('../models/notificationModel');
const notificationsController = require('../controllers/notificationsController');
const { notifyUsers } = require('../services/pushService');
const {
  createTelegramLinkToken,
  verifyTelegramLinkToken,
  createTelegramDeepLink,
  getTelegramWebhookSecret,
  sendTelegramLoginOtp,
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
  const telegramCalls = [];

  try {
    setTelegramFetchOverride(async (url, opts) => {
      const body = opts?.body ? JSON.parse(opts.body) : {};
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
          return { ok: true, result: { message_id: 42 } };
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

    // 1. Deep-link token generation & verification
    const token = createTelegramLinkToken(userId);
    assert(token.length <= 64 && /^[A-Za-z0-9_-]+$/.test(token), 'Token must obey Telegram /start payload format');
    const verified = verifyTelegramLinkToken(token);
    assert.strictEqual(verified.valid, true);
    assert.strictEqual(verified.userId, userId);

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

    // 7. Webhook /stop unlinks chat cleanly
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
