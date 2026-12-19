const crypto = require('crypto');
const { doubleCsrf } = require('csrf-csrf');

const isSecureCookie = process.env.COOKIE_SECURE === 'true' || process.env.VERCEL === '1';
const csrfCookieName = isSecureCookie ? '__Host-nss.x-csrf-token' : 'nss.x-csrf-token';

const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => process.env.SESSION_SECRET,
  getSessionIdentifier: (req) => req.cookies?.nss_csrf_sid || 'anonymous',
  cookieName: csrfCookieName,
  cookieOptions: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookie,
    path: '/'
  },
  getCsrfTokenFromRequest: (req) => req.headers['x-csrf-token'],
  errorConfig: {
    statusCode: 403,
    message: 'Invalid or expired CSRF token. Please refresh and try again.',
    code: 'EBADCSRFTOKEN'
  }
});

function issueCsrfToken(req, res) {
  req.cookies = req.cookies || {};
  if (!req.cookies.nss_csrf_sid) {
    const sid = crypto.randomBytes(16).toString('hex');
    res.cookie('nss_csrf_sid', sid, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecureCookie,
      path: '/'
    });
    req.cookies.nss_csrf_sid = sid;
  }

  // Clear legacy non-prefixed cookie when operating under __Host- secure cookies
  if (isSecureCookie && req.cookies['nss.x-csrf-token']) {
    res.clearCookie('nss.x-csrf-token', { path: '/' });
  }

  // Reuse an already-valid CSRF token for this browser session so open tabs/PWA don't invalidate each other
  return generateCsrfToken(req, res, { overwrite: false });
}

module.exports = {
  csrfProtection: doubleCsrfProtection,
  issueCsrfToken
};
