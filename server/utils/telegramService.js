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

function buildInlineKeyboard({ buttonText = null, buttonUrl = null, callbackButtons = null } = {}) {
  const rows = [];
  if (Array.isArray(callbackButtons) && callbackButtons.length > 0) {
    if (Array.isArray(callbackButtons[0])) {
      rows.push(...callbackButtons.filter((row) => Array.isArray(row) && row.length > 0));
    } else {
      rows.push(callbackButtons);
    }
  }
  if (buttonText && buttonUrl) {
    rows.push([{ text: buttonText, url: resolvePortalUrl(buttonUrl) }]);
  }
  return rows.length > 0 ? { inline_keyboard: rows } : null;
}

async function callTelegramJson(method, bodyObj) {
  const { configured, botToken } = getTelegramConfig();
  if (!configured) return { ok: false, skipped: true };

  const httpFetch = getHttpFetch();
  const endpoint = `https://api.telegram.org/bot${botToken}/${method}`;

  const doPost = async () => {
    const resp = await httpFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj)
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
    return { ok: true, result: attempt.data.result || null };
  }

  const blocked = attempt.status === 403;
  const errDesc = attempt.data?.description || `HTTP ${attempt.status}`;
  console.error(`[TELEGRAM ${method.toUpperCase()} ERROR]`, attempt.status, errDesc);
  return { ok: false, status: attempt.status, blocked, error: errDesc };
}

async function sendTelegramMessage(
  chatId,
  htmlText,
  { buttonText = null, buttonUrl = null, callbackButtons = null } = {}
) {
  const { configured } = getTelegramConfig();
  if (!configured || !chatId) {
    return { ok: false, skipped: true };
  }

  const payload = {
    chat_id: String(chatId),
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };

  const replyMarkup = buildInlineKeyboard({ buttonText, buttonUrl, callbackButtons });
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }

  const res = await callTelegramJson('sendMessage', payload);
  if (res.ok) {
    return { ok: true, messageId: res.result?.message_id || null };
  }
  return res;
}

async function sendTelegramDocument(
  chatId,
  fileBufferOrId,
  {
    filename = 'NSS_Document.pdf',
    mimeType = 'application/pdf',
    caption = '',
    buttonText = null,
    buttonUrl = null,
    callbackButtons = null
  } = {}
) {
  const { configured, botToken } = getTelegramConfig();
  if (!configured || !chatId || !fileBufferOrId) {
    return { ok: false, skipped: true };
  }

  const replyMarkup = buildInlineKeyboard({ buttonText, buttonUrl, callbackButtons });

  if (typeof fileBufferOrId === 'string') {
    const payload = {
      chat_id: String(chatId),
      document: fileBufferOrId,
      parse_mode: 'HTML'
    };
    if (caption) payload.caption = caption.slice(0, 1024);
    if (replyMarkup) payload.reply_markup = replyMarkup;
    const res = await callTelegramJson('sendDocument', payload);
    if (res.ok) {
      return {
        ok: true,
        messageId: res.result?.message_id || null,
        fileId: res.result?.document?.file_id || fileBufferOrId
      };
    }
    return res;
  }

  const httpFetch = getHttpFetch();
  const endpoint = `https://api.telegram.org/bot${botToken}/sendDocument`;

  const doMultipartPost = async () => {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('document', new Blob([fileBufferOrId], { type: mimeType }), filename);
    if (caption) {
      form.append('caption', caption.slice(0, 1024));
      form.append('parse_mode', 'HTML');
    }
    if (replyMarkup) {
      form.append('reply_markup', JSON.stringify(replyMarkup));
    }

    const resp = await httpFetch(endpoint, {
      method: 'POST',
      body: form
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, data };
  };

  let attempt = await doMultipartPost();
  if (attempt.status === 429) {
    const retrySec = Math.min(Number(attempt.data?.parameters?.retry_after || 1), 5);
    await new Promise((r) => setTimeout(r, retrySec * 1000));
    attempt = await doMultipartPost();
  }

  if (attempt.status >= 200 && attempt.status < 300 && attempt.data?.ok) {
    return {
      ok: true,
      messageId: attempt.data.result?.message_id || null,
      fileId: attempt.data.result?.document?.file_id || null
    };
  }

  const blocked = attempt.status === 403;
  const errDesc = attempt.data?.description || `HTTP ${attempt.status}`;
  console.error('[TELEGRAM SENDDOCUMENT ERROR]', attempt.status, String(chatId), errDesc);
  return { ok: false, status: attempt.status, blocked, error: errDesc };
}

async function answerCallbackQuery(callbackQueryId, { text = '', showAlert = false } = {}) {
  if (!callbackQueryId) return { ok: false, skipped: true };
  const payload = { callback_query_id: String(callbackQueryId) };
  if (text) payload.text = String(text).slice(0, 200);
  if (showAlert) payload.show_alert = true;
  return callTelegramJson('answerCallbackQuery', payload);
}

async function sendChatAction(chatId, action = 'upload_document') {
  if (!chatId) return { ok: false, skipped: true };
  return callTelegramJson('sendChatAction', { chat_id: String(chatId), action });
}

const BOT_COMMANDS = [
  { command: 'attendance', description: 'Check your live NSS attendance percentage' },
  { command: 'certificates', description: 'View & download issued NSS certificates (PDF)' },
  { command: 'od', description: 'Check On-Duty (OD) status & open windows' },
  { command: 'events', description: 'See open & upcoming NSS events' },
  { command: 'slip', description: 'Download your NSS Registration Slip (PDF)' },
  { command: 'report', description: 'Unit/University summary (Leaders & Admin)' },
  { command: 'help', description: 'Show all bot commands' },
  { command: 'stop', description: 'Disconnect Telegram alerts' }
];

async function setTelegramCommands() {
  return callTelegramJson('setMyCommands', { commands: BOT_COMMANDS });
}

async function sendTelegramNotificationBatch(
  linkedRows = [],
  { title, body, url = '/', perUserCallbackButtons = null } = {}
) {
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
      batch.map((row) => {
        const extraButtons =
          perUserCallbackButtons instanceof Map
            ? perUserCallbackButtons.get(Number(row.id))
            : perUserCallbackButtons?.[Number(row.id)] || perUserCallbackButtons?.[row.id] || null;
        return sendTelegramMessage(row.telegram_chat_id, html, {
          callbackButtons: extraButtons,
          buttonText: 'Open NSS PU Portal',
          buttonUrl: url
        });
      })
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
      allowed_updates: ['message', 'callback_query']
    })
  });
  const data = await resp.json().catch(() => ({}));
  await setTelegramCommands().catch(() => {});
  return { ok: Boolean(resp.ok && data.ok), webhookUrl, data };
}

module.exports = {
  getTelegramConfig,
  getTelegramWebhookSecret,
  createTelegramLinkToken,
  verifyTelegramLinkToken,
  createTelegramDeepLink,
  escapeHtml,
  resolvePortalUrl,
  sendTelegramMessage,
  sendTelegramDocument,
  answerCallbackQuery,
  sendChatAction,
  setTelegramCommands,
  sendTelegramNotificationBatch,
  sendTelegramLoginOtp,
  registerTelegramWebhook,
  setTelegramFetchOverride
};
