const rateLimit = require('express-rate-limit');
const { isRedisEnabled, incrementRateLimit } = require('../config/redis');

function getClientIp(req) {
  const cfIp = req.headers && req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createDistributedLimiter({ prefix, windowMs, max, message, keyGenerator = null }) {
  const memoryFallback = rateLimit({
    windowMs,
    max,
    message,
    keyGenerator: keyGenerator || ((req) => getClientIp(req)),
    standardHeaders: true,
    legacyHeaders: false
  });
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

  return async function distributedRateLimiter(req, res, next) {
    if (!isRedisEnabled()) {
      return memoryFallback(req, res, next);
    }
    const bucketKey = keyGenerator ? keyGenerator(req) : getClientIp(req);
    const key = `nss:rl:${prefix}:${bucketKey}`;
    const result = await incrementRateLimit(key, windowSeconds).catch(() => null);
    if (!result) {
      return memoryFallback(req, res, next);
    }

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - result.count)));
    res.setHeader('RateLimit-Reset', String(result.ttlSeconds));

    if (result.count > max) {
      return res.status(429).json({
        success: false,
        error: message
      });
    }
    return next();
  };
}

const loginLimiter = createDistributedLimiter({
  prefix: 'login',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 40, // Supports shared campus Wi-Fi IP without blocking classes
  message: 'Too many login attempts from this network, please try again after 15 minutes.'
});

const volunteerLoginLimiter = createDistributedLimiter({
  prefix: 'vol_login',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60, // Supports shared campus Wi-Fi IP during events
  message: 'Too many login attempts from this network, please try again after 15 minutes.'
});

const registrationLimiter = createDistributedLimiter({
  prefix: 'reg',
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 120, // Supports campus computer-lab / Wi-Fi recruitment drives
  message: 'Too many registration requests from this network, please try again later.'
});

const otpLimiter = createDistributedLimiter({
  prefix: 'otp',
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 10, // Limit each IP to 10 OTP attempts per 10 minutes
  message: 'Too many OTP verification attempts from this network. Please wait 10 minutes before trying again.'
});

const pdfLimiter = createDistributedLimiter({
  prefix: 'pdf',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60, // Supports shared campus Wi-Fi downloads
  message: 'Too many PDF download requests from this network. Please try again after 15 minutes.'
});

const trackingLimiter = createDistributedLimiter({
  prefix: 'track',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60, // Supports shared campus Wi-Fi status checks
  message: 'Too many status tracking searches from this network. Please try again in a few minutes.'
});

const qrCheckinLimiter = createDistributedLimiter({
  prefix: 'qr',
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // Per authenticated volunteer (so campus Wi-Fi users never block each other)
  keyGenerator: (req) => (req.user?.id ? `u:${req.user.id}` : getClientIp(req)),
  message: 'Too many QR check-in attempts. Please wait a few minutes before trying again.'
});

const legacyLookupLimiter = createDistributedLimiter({
  prefix: 'legacy_lookup',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 40,
  message: 'Too many UID lookup attempts from this network. Please try again in a few minutes.'
});

module.exports = {
  loginLimiter,
  volunteerLoginLimiter,
  registrationLimiter,
  otpLimiter,
  pdfLimiter,
  trackingLimiter,
  qrCheckinLimiter,
  legacyLookupLimiter
};
