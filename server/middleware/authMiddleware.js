/**
 * Authentication, Role Authorization, Unit Scoping & Session Management Middleware
 * Supports unified API session auth (req.session.user) and legacy EJS admin auth (req.session.admin).
 */

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 Minutes Inactivity Timeout

function clearAuthCookies(res) {
  const cookieOptions = {
    path: '/',
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: 'lax'
  };
  res.clearCookie('nss_session_id', cookieOptions);
  res.clearCookie('nss_session_id', { path: '/' });
  res.clearCookie('connect.sid', cookieOptions);
  res.clearCookie('connect.sid', { path: '/' });
  res.clearCookie('nss_trusted_device', cookieOptions);
  res.clearCookie('nss_trusted_device', { path: '/' });
}

function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

/**
 * Attaches session information to response locals for legacy EJS view templates
 */
exports.attachSessionLocals = (req, res, next) => {
  const admin = req.session && req.session.admin ? req.session.admin : null;
  res.locals.admin = admin;
  res.locals.isAuthenticated = !!admin;
  next();
};

/**
 * Legacy EJS admin authentication middleware (kept until Phase 9)
 */
exports.isAuthenticated = (req, res, next) => {
  if (!req.session || !req.session.admin) {
    if (req.xhr || (req.path && req.path.includes('/api/')) || (req.headers && req.headers.accept && req.headers.accept.includes('json'))) {
      return res.status(401).json({ success: false, error: 'Session expired. Please log in again.' });
    }
    return res.redirect('/admin/login?error=Logged+out+because+another+device+logged+in+or+session+ended.');
  }

  const now = Date.now();
  const lastActivity = req.session.lastActivity || now;

  if (now - lastActivity > IDLE_TIMEOUT_MS) {
    delete req.session.admin;
    delete req.session.user;
    delete req.session.pendingLogin;
    delete req.session.pendingAuth;
    return req.session.destroy(() => {
      clearAuthCookies(res);
      if (req.xhr || (req.path && req.path.includes('/api/')) || (req.headers && req.headers.accept && req.headers.accept.includes('json'))) {
        return res.status(401).json({ success: false, error: 'Session expired due to inactivity. Please log in again.' });
      }
      res.redirect('/admin/login?error=Session+expired+due+to+inactivity.+Please+log+in+again.');
    });
  }

  const fullPath = req.originalUrl ? req.originalUrl.split('?')[0] : req.path;
  const isPasswordChangeAllowedPath =
    fullPath === '/admin/change-password' ||
    fullPath === '/admin/logout';

  if (req.session.admin.mustChangePassword && !isPasswordChangeAllowedPath) {
    if (req.xhr || (req.path && req.path.includes('/api/')) || (req.headers && req.headers.accept && req.headers.accept.includes('json'))) {
      return res.status(403).json({
        success: false,
        mustChangePassword: true,
        error: 'Password change required before accessing this resource.'
      });
    }
    return res.redirect('/admin/change-password?forced=1');
  }

  if (req.path !== '/admin/api/live-stats') {
    req.session.lastActivity = now;
  }
  res.locals.admin = req.session.admin;
  res.locals.isAuthenticated = true;
  setNoStoreHeaders(res);

  next();
};

/**
 * Legacy EJS guest redirect middleware
 */
exports.isGuest = (req, res, next) => {
  if (req.session && req.session.admin) {
    if (req.session.admin.mustChangePassword) {
      return res.redirect('/admin/change-password?forced=1');
    }
    return res.redirect('/admin/dashboard');
  }
  next();
};

/**
 * API: Require authenticated user session (checks 5-minute idle timeout)
 */
exports.requireAuth = (req, res, next) => {
  const sessionUser = req.session && req.session.user ? req.session.user : null;
  if (!sessionUser) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please log in.' });
  }

  const now = Date.now();
  const lastActivity = req.session.lastActivity || now;

  if (now - lastActivity > IDLE_TIMEOUT_MS) {
    delete req.session.user;
    delete req.session.admin;
    delete req.session.pendingAuth;
    delete req.session.pendingLogin;
    return req.session.destroy(() => {
      clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        error: 'Session expired due to inactivity. Please log in again.'
      });
    });
  }

  if (sessionUser.status && sessionUser.status !== 'active') {
    return res.status(403).json({ success: false, error: 'Account is inactive. Contact administrator.' });
  }

  req.session.lastActivity = now;
  req.user = sessionUser;
  setNoStoreHeaders(res);
  next();
};

/**
 * API: Block access if user must change their temporary/first-login password
 */
exports.mustChangePasswordGuard = (req, res, next) => {
  if (req.user && req.user.mustChangePassword) {
    return res.status(403).json({
      success: false,
      mustChangePassword: true,
      error: 'You must change your temporary password before continuing.'
    });
  }
  next();
};

/**
 * API: Restrict route to specific roles (e.g. requireRole('admin', 'coordinator'))
 */
exports.requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: insufficient permissions for your role.'
      });
    }
    next();
  };
};

/**
 * API: Enforce server-side unit scoping for coordinators.
 * Sets req.scopedUnit = user.unit_number for coordinators, or null (all units) for admins.
 */
exports.scopeToUnit = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  if (req.user.role === 'coordinator') {
    if (!req.user.unit_number) {
      return res.status(403).json({
        success: false,
        error: 'Coordinator account is not assigned to an NSS Unit.'
      });
    }
    req.scopedUnit = req.user.unit_number;
  } else {
    req.scopedUnit = null;
  }
  next();
};

exports.clearAuthCookies = clearAuthCookies;
