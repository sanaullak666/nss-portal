const crypto = require('crypto');

function computeEventDigest(qrSecret, eventId) {
  return crypto
    .createHmac('sha256', qrSecret)
    .update(`${eventId}:static`)
    .digest();
}

function generateLiveToken(qrSecret, eventId) {
  const digest = computeEventDigest(qrSecret, eventId);
  const code = String(digest.readUInt32BE(0) % 1000000).padStart(6, '0');
  const sig = digest.toString('hex').slice(0, 24);

  return {
    eventId: Number(eventId),
    window: 0,
    code,
    sig,
    payload: JSON.stringify({ eventId: Number(eventId), window: 0, code, sig }),
    expiresInSeconds: null
  };
}

function safeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyLiveToken(qrSecret, eventId, { code, sig }) {
  const digest = computeEventDigest(qrSecret, eventId);
  const expectedCode = String(digest.readUInt32BE(0) % 1000000).padStart(6, '0');
  const expectedSig = digest.toString('hex').slice(0, 24);

  if (sig && safeEqualString(sig, expectedSig)) {
    return true;
  }
  if (!sig && code && safeEqualString(String(code).trim(), expectedCode)) {
    return true;
  }
  return false;
}

module.exports = {
  generateLiveToken,
  verifyLiveToken
};
