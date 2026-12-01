const crypto = require('crypto');
const { getAadhaarKeyBuffer } = require('../config/env');

const CIPHER_PREFIX = 'enc:v1:';

function normalizeAadhaar(aadhaar) {
  return String(aadhaar || '').replace(/\s+/g, '').trim();
}

function getHmacKey() {
  if (process.env.AADHAAR_HASH_SECRET && process.env.AADHAAR_HASH_SECRET.trim()) {
    return Buffer.from(process.env.AADHAAR_HASH_SECRET.trim(), 'utf8');
  }
  const encKey = getAadhaarKeyBuffer();
  return crypto.createHash('sha256').update(Buffer.concat([encKey, Buffer.from(':aadhaar-hash-v1')])).digest();
}

function encryptAadhaar(aadhaar) {
  const clean = normalizeAadhaar(aadhaar);
  if (!clean) throw new Error('Cannot encrypt empty Aadhaar number.');
  if (clean.startsWith(CIPHER_PREFIX)) return clean;

  const key = getAadhaarKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${CIPHER_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptAadhaar(storedValue) {
  if (!storedValue) return null;
  const val = String(storedValue);
  if (!val.startsWith(CIPHER_PREFIX)) {
    return val;
  }

  const parts = val.slice(CIPHER_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted Aadhaar value.');
  }

  const [ivHex, tagHex, dataHex] = parts;
  const key = getAadhaarKeyBuffer();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

function hashAadhaar(aadhaar) {
  const clean = normalizeAadhaar(aadhaar);
  if (!clean) return null;
  return crypto.createHmac('sha256', getHmacKey()).update(clean).digest('hex');
}

function getAadhaarLast4(aadhaar) {
  const clean = normalizeAadhaar(aadhaar);
  if (!clean || clean.length < 4) return 'XXXX';
  return clean.slice(-4);
}

function maskAadhaar(input) {
  if (!input) return 'XXXX-XXXX-XXXX';
  if (typeof input === 'object') {
    if (input.aadhaar_last4 && /^\d{4}$/.test(String(input.aadhaar_last4))) {
      return `XXXX-XXXX-${input.aadhaar_last4}`;
    }
    if (input.aadhaar_masked) {
      return input.aadhaar_masked;
    }
    const raw = input.aadhaar_number ? String(input.aadhaar_number) : '';
    if (/^\d{12}$/.test(raw)) {
      return `XXXX-XXXX-${raw.slice(-4)}`;
    }
    return 'XXXX-XXXX-XXXX';
  }
  const str = normalizeAadhaar(input);
  if (/^\d{12}$/.test(str)) {
    return `XXXX-XXXX-${str.slice(-4)}`;
  }
  if (/^\d{4}$/.test(str)) {
    return `XXXX-XXXX-${str}`;
  }
  return 'XXXX-XXXX-XXXX';
}

module.exports = {
  CIPHER_PREFIX,
  normalizeAadhaar,
  encryptAadhaar,
  decryptAadhaar,
  hashAadhaar,
  getAadhaarLast4,
  maskAadhaar
};
