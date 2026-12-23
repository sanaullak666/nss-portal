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

function createDistributedLimiter({ prefix, windowMs, max, message }) {
  const memoryFallback = rateLimit({
    windowMs,
    max,
    message,
    standardHeaders: true,
    legacyHeaders: false
  });
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));

  return async function distributedRateLimiter(req, res, next) {
    if (!isRedisEnabled()) {
      return memoryFallback(req, res, next);
    }
    const ip = getClientIp(req);
    const key = `nss:rl:${prefix}:${ip}`;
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
  max: 10, // Limit each IP to 10 login requests per 15 minutes
  message: 'Too many login attempts from this IP, please try again after 15 minutes.'
});

const volunteerLoginLimiter = createDistributedLimiter({
  prefix: 'vol_login',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // Limit each IP to 15 volunteer login requests per 15 minutes
  message: 'Too many login attempts from this IP, please try again after 15 minutes.'
});

const registrationLimiter = createDistributedLimiter({
  prefix: 'reg',
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 30, // Limit each IP to 30 submissions per hour
  message: 'Too many registration requests from this IP, please try again later.'
});

const otpLimiter = createDistributedLimiter({
  prefix: 'otp',
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5, // Limit each IP to 5 OTP attempts per 10 minutes
  message: 'Too many OTP verification attempts from this IP. Please wait 10 minutes before trying again.'
});

const pdfLimiter = createDistributedLimiter({
  prefix: 'pdf',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // Limit each IP to 15 PDF downloads per 15 minutes
  message: 'Too many PDF download requests from this IP. Please try again after 15 minutes.'
});

const trackingLimiter = createDistributedLimiter({
  prefix: 'track',
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Limit each IP to 20 tracking lookups per 15 minutes
  message: 'Too many status tracking searches from this IP. Please try again in a few minutes.'
});

const qrCheckinLimiter = createDistributedLimiter({
  prefix: 'qr',
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // Limit each IP to 20 QR check-in attempts per 10 minutes
  message: 'Too many QR check-in attempts from this IP. Please try again shortly.'
});

module.exports = {
  loginLimiter,
  volunteerLoginLimiter,
  registrationLimiter,
  otpLimiter,
  pdfLimiter,
  trackingLimiter,
  qrCheckinLimiter
};
