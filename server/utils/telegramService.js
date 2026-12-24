const crypto = require('crypto');

const LINK_TOKEN_TTL_SEC = 15 * 60; // 15 minutes
let fetchOverride = null;

function setTelegramFetchOverride(fn) {
  fetchOverride = fn || null;
}

function getHttpFetch() {
  return fetchOverride || fetch;
}

function getTelegramConfig() {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || '')
    .trim()
    .replace(/^@+/, '');
  const configured = Boolean(botToken && botUsername);
  return {
    configured,
    botToken,
    botUsername
  };
}

function getTelegramWebhookSecret() {
  const explicit = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (explicit) return explicit;
  const { botToken } = getTelegramConfig();
  const baseSecret = (process.env.SESSION_SECRET || '').trim();
  if (!botToken || !baseSecret) return '';
  return crypto
    .createHmac('sha256', baseSecret)
    .update(`nss-telegram-webhook:${botToken}`)
    .digest('hex')
    .slice(0, 48);
}

function getLinkSigningKey() {
  return (
    (process.env.TELEGRAM_LINK_SECRET || '').trim() ||
    (process.env.SESSION_SECRET || '').trim() ||
    (process.env.TELEGRAM_BOT_TOKEN || '').trim()
  );
}

function createTelegramLinkToken(userId, nowMs = Date.now()) {
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid <= 0) {
    throw new Error('Valid userId is required for Telegram link token.');
  }
  const key = getLinkSigningKey();
  if (!key) {
    throw new Error('Missing signing secret for Telegram link token.');
  }
  const expSec = Math.floor(nowMs / 1000) + LINK_TOKEN_TTL_SEC;
  const payload = `${uid}_${expSec}`;
  // Hex uses only [0-9a-f] so it never embeds '_' delimiters, keeping payload <= 64 chars
  const sig = crypto
    .createHmac('sha256', key)
    .update(payload)
    .digest('hex')
    .slice(0, 24);
  return `${payload}_${sig}`;
}

function timingSafeMatch(sig, expectedSig) {
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyTelegramLinkToken(token, nowMs = Date.now()) {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Missing token.' };
  }
  const match = token.trim().match(/^(\d+)_(\d+)_([A-Za-z0-9_-]+)$/);
  if (!match) {
    return { valid: false, reason: 'Malformed token.' };
  }
  const [, uidStr, expStr, sig] = match;
  const userId = Number(uidStr);
  const expSec = Number(expStr);
  if (!Number.isInteger(userId) || userId <= 0 || !Number.isFinite(expSec)) {
    return { valid: false, reason: 'Invalid token claims.' };
  }
  if (Math.floor(nowMs / 1000) > expSec) {
    return { valid: false, reason: 'Link expired. Please click Connect Telegram in the portal again.' };
  }
  const key = getLinkSigningKey();
  if (!key) {
    return { valid: false, reason: 'Server signing secret missing.' };
  }
  const payload = `${userId}_${expSec}`;
  const expectedHex = crypto.createHmac('sha256', key).update(payload).digest('hex').slice(0, 24);
  const expectedB64Url = crypto.createHmac('sha256', key).update(payload).digest('base64url').slice(0, 22);

  if (!timingSafeMatch(sig, expectedHex) && !timingSafeMatch(sig, expectedB64Url)) {
    return { valid: false, reason: 'Invalid token signature.' };
  }
  return { valid: true, userId };
}

function createTelegramDeepLink(userId) {
  const { configured, botUsername } = getTelegramConfig();
  if (!configured) return null;
  const token = createTelegramLinkToken(userId);
  return `https://t.me/${botUsername}?start=${token}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolvePortalUrl(relativeOrFullUrl) {
  const base =
    (process.env.PUBLIC_PORTAL_URL || 'https://nssportalpu.vercel.app').replace(/\/+$/, '');
  const raw = String(relativeOrFullUrl || '/').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${base}${raw.startsWith('/') ? raw : `/${raw}`}`;
}

async function sendTelegramMessage(
  chatId,
  htmlText,
  { buttonText = null, buttonUrl = null, replyMarkup = null } = {}
) {
  const { configured, botToken } = getTelegramConfig();
  if (!configured || !chatId) {
    return { ok: false, skipped: true };
  }

  const httpFetch = getHttpFetch();
  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const payload = {
    chat_id: String(chatId),
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };

  if (replyMarkup && typeof replyMarkup === 'object') {
    payload.reply_markup = replyMarkup;
  } else if (buttonText && buttonUrl) {
    payload.reply_markup = {
      inline_keyboard: [[{ text: buttonText, url: resolvePortalUrl(buttonUrl) }]]
    };
  }

  const doPost = async () => {
    const resp = await httpFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  };

  let attempt = await doPost();
  if (attempt.status === 429) {
    const retrySec = Math.min(Number(attempt.data?.parameters?.retry_after || 1), 5);
    await new Promise((r) => setTimeout(r, retrySec * 1000));
    attempt = await doPost();
  }

  if (attempt.status >= 200 && attempt.status < 300 && attempt.data?.ok) {
    return { ok: true, messageId: attempt.data.result?.message_id || null };
  }

  const blocked = attempt.status === 403;
  const errDesc = attempt.data?.description || `HTTP ${attempt.status}`;
  console.error('[TELEGRAM SEND ERROR]', attempt.status, String(chatId), errDesc);
  return { ok: false, status: attempt.status, blocked, error: errDesc };
}

async function sendTelegramNotificationBatch(linkedRows = [], { title, body, url = '/' }) {
  const { configured } = getTelegramConfig();
  if (!configured || !Array.isArray(linkedRows) || linkedRows.length === 0) {
    return { sent: 0, failed: 0, blockedChatIds: [] };
  }

  const html = `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`;
  const blockedChatIds = [];
  let sent = 0;
  let failed = 0;

  // Pace <= 25 messages/sec to stay well inside Telegram's 30 msg/s global ceiling
  const BATCH_SIZE = 20;
  for (let i = 0; i < linkedRows.length; i += BATCH_SIZE) {
    const batch = linkedRows.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((row) =>
        sendTelegramMessage(row.telegram_chat_id, html, {
          buttonText: 'Open NSS PU Portal',
          buttonUrl: url
        })
      )
    );

    results.forEach((res, idx) => {
      if (res.ok) {
        sent++;
      } else if (!res.skipped) {
        failed++;
        if (res.blocked && batch[idx]?.telegram_chat_id) {
          blockedChatIds.push(batch[idx].telegram_chat_id);
        }
      }
    });

    if (i + BATCH_SIZE < linkedRows.length) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  return { sent, failed, blockedChatIds };
}

async function sendTelegramLoginOtp(chatId, otpCode, accountLabel = 'User') {
  const html = [
    '<b>NSS PU Portal — Login Verification OTP</b>',
    '',
    `Hello ${escapeHtml(accountLabel)},`,
    `Your 6-digit verification OTP is: <code>${escapeHtml(otpCode)}</code>`,
    '',
    'Valid for <b>10 minutes</b>. Do not share this code with anyone.'
  ].join('\n');

  return sendTelegramMessage(chatId, html);
}

async function registerTelegramWebhook(publicBaseUrl) {
  const { configured, botToken } = getTelegramConfig();
  if (!configured) {
    return { ok: false, error: 'Telegram bot token or username not configured.' };
  }
  const secretToken = getTelegramWebhookSecret();
  const webhookUrl = `${String(publicBaseUrl).replace(/\/+$/, '')}/api/telegram/webhook`;
  const httpFetch = getHttpFetch();

  const resp = await httpFetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: ['message']
    })
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: Boolean(resp.ok && data.ok), webhookUrl, data };
}

module.exports = {
  getTelegramConfig,
  getTelegramWebhookSecret,
  createTelegramLinkToken,
  verifyTelegramLinkToken,
  createTelegramDeepLink,
  escapeHtml,
  sendTelegramMessage,
  sendTelegramNotificationBatch,
  sendTelegramLoginOtp,
  registerTelegramWebhook,
  setTelegramFetchOverride
};
