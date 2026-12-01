const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

let validated = false;

function getAadhaarKeyBuffer() {
  const rawKey = (process.env.AADHAAR_ENCRYPTION_KEY || '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    throw new Error(
      'Missing or invalid AADHAAR_ENCRYPTION_KEY environment variable. Expected a 64-character hex string (32 bytes).'
    );
  }
  return Buffer.from(rawKey, 'hex');
}

function validateEnv({ requireSessionSecret = true, requireAadhaarKey = true } = {}) {
  const missing = [];

  const hasDatabaseUrl = Boolean(
    (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) ||
      (process.env.POSTGRES_URL && process.env.POSTGRES_URL.trim())
  );
  const hasDbParts = !!(
    process.env.DB_HOST &&
    process.env.DB_USER &&
    process.env.DB_PASSWORD &&
    process.env.DB_NAME
  );

  if (!hasDatabaseUrl && !hasDbParts) {
    missing.push('DATABASE_URL (or DB_HOST, DB_USER, DB_PASSWORD, DB_NAME)');
  }

  if (requireSessionSecret && (!process.env.SESSION_SECRET || !process.env.SESSION_SECRET.trim())) {
    missing.push('SESSION_SECRET');
  }

  if (requireAadhaarKey) {
    const rawKey = (process.env.AADHAAR_ENCRYPTION_KEY || '').trim();
    if (!rawKey) {
      missing.push('AADHAAR_ENCRYPTION_KEY');
    } else if (!/^[0-9a-fA-F]{64}$/.test(rawKey)) {
      throw new Error(
        'Invalid AADHAAR_ENCRYPTION_KEY environment variable. Must be a 64-character hex string (32 bytes).'
      );
    }
  }

  if (missing.length > 0) {
    throw new Error(`Startup aborted: Missing required environment variable(s): ${missing.join(', ')}`);
  }

  validated = true;
}

function isValidated() {
  return validated;
}

module.exports = {
  validateEnv,
  getAadhaarKeyBuffer,
  isValidated
};
