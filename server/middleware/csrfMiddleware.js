const crypto = require('crypto');
const { doubleCsrf } = require('csrf-csrf');

const isSecureCookie = process.env.COOKIE_SECURE === 'true';

const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => process.env.SESSION_SECRET,
  getSessionIdentifier: (req) => req.cookies?.nss_csrf_sid || 'anonymous',
  cookieName: isSecureCookie ? '__Host-nss.x-csrf-token' : 'nss.x-csrf-token',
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
  return generateCsrfToken(req, res, { overwrite: true });
}

module.exports = {
  csrfProtection: doubleCsrfProtection,
  issueCsrfToken
};
