const crypto = require('crypto');

const WINDOW_SECONDS = 60;

function getWindowForTimestamp(ms = Date.now()) {
  return Math.floor(ms / (WINDOW_SECONDS * 1000));
}

function computeWindowDigest(qrSecret, eventId, timeWindow) {
  return crypto
    .createHmac('sha256', qrSecret)
    .update(`${eventId}:${timeWindow}`)
    .digest();
}

function generateLiveToken(qrSecret, eventId, nowMs = Date.now()) {
  const timeWindow = getWindowForTimestamp(nowMs);
  const digest = computeWindowDigest(qrSecret, eventId, timeWindow);
  const code = String(digest.readUInt32BE(0) % 1000000).padStart(6, '0');
  const sig = digest.toString('hex').slice(0, 24);
  const expiresInSeconds = WINDOW_SECONDS - (Math.floor(nowMs / 1000) % WINDOW_SECONDS);

  return {
    eventId: Number(eventId),
    window: timeWindow,
    code,
    sig,
    payload: JSON.stringify({ eventId: Number(eventId), window: timeWindow, code, sig }),
    expiresInSeconds
  };
}

function safeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyLiveToken(qrSecret, eventId, { code, sig, window: submittedWindow }, nowMs = Date.now()) {
  const currentWindow = getWindowForTimestamp(nowMs);
  const allowedWindows = [currentWindow, currentWindow - 1];

  for (const w of allowedWindows) {
    if (submittedWindow !== undefined && submittedWindow !== null && Number(submittedWindow) !== w) {
      continue;
    }
    const digest = computeWindowDigest(qrSecret, eventId, w);
    const expectedCode = String(digest.readUInt32BE(0) % 1000000).padStart(6, '0');
    const expectedSig = digest.toString('hex').slice(0, 24);

    if (sig && safeEqualString(sig, expectedSig)) {
      return true;
    }
    if (!sig && code && safeEqualString(String(code).trim(), expectedCode)) {
      return true;
    }
  }
  return false;
}

module.exports = {
  generateLiveToken,
  verifyLiveToken
};
