/**
 * Authentication, Role Authorization, Unit Scoping & Session Management Middleware
 */

const UserModel = require('../models/userModel');
const { cacheGetOrSet, invalidateUserCache } = require('../config/redis');

const IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 Hours Inactivity Timeout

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
 * Require authenticated user session (checks 5-minute idle timeout & syncs live DB user state)
 */
exports.requireAuth = async (req, res, next) => {
  const sessionUser = req.session && req.session.user ? req.session.user : null;
  if (!sessionUser) {
    return res.status(401).json({ success: false, error: 'Authentication required. Please log in.' });
  }

  const now = Date.now();
  const isBackgroundSync = req.get('x-background-sync') === '1';
  const lastActivity = req.session.lastActivity || now;

  if (now - lastActivity > IDLE_TIMEOUT_MS) {
    delete req.session.user;
    delete req.session.admin;
    delete req.session.pendingAuth;
    return req.session.destroy(() => {
      clearAuthCookies(res);
      return res.status(401).json({
        success: false,
        error: 'Session expired due to inactivity. Please log in again.'
      });
    });
  }

  try {
    if (sessionUser.id) {
      const freshUser = await cacheGetOrSet(`nss:user:${sessionUser.id}`, 30, async () => {
        const dbUser = await UserModel.findById(sessionUser.id);
        if (!dbUser) return { _missing: true };
        return {
          id: dbUser.id,
          name: dbUser.name,
          email: dbUser.email,
          username: dbUser.username,
          role: dbUser.role,
          unit_number: dbUser.unit_number || null,
          status: dbUser.status,
          must_change_password: !!dbUser.must_change_password
        };
      });
      if (!freshUser || freshUser._missing || freshUser.status !== 'active') {
        await invalidateUserCache(sessionUser.id).catch(() => {});
        delete req.session.user;
        delete req.session.admin;
        delete req.session.pendingAuth;
        return req.session.destroy(() => {
          clearAuthCookies(res);
          return res.status(403).json({
            success: false,
            error: 'Account is inactive or unavailable. Contact administrator.'
          });
        });
      }

      const syncedUser = {
        id: freshUser.id,
        name: freshUser.name,
        email: freshUser.email,
        username: freshUser.username,
        role: freshUser.role,
        unit_number: freshUser.unit_number || null,
        status: freshUser.status,
        mustChangePassword: !!freshUser.must_change_password
      };
      req.session.user = syncedUser;
      req.user = syncedUser;
    } else {
      if (sessionUser.status && sessionUser.status !== 'active') {
        return res.status(403).json({ success: false, error: 'Account is inactive. Contact administrator.' });
      }
      req.user = sessionUser;
    }
  } catch (err) {
    console.error('RequireAuth DB Sync Error:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to verify active session.' });
  }

  // Passive background polls verify session validity without resetting the inactivity timer.
  if (!isBackgroundSync || !req.session.lastActivity) {
    req.session.lastActivity = now;
  }
  setNoStoreHeaders(res);
  next();
};

/**
 * Block access if user must change their temporary/first-login password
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
 * Restrict route to specific roles (e.g. requireRole('admin', 'coordinator'))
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
 * Enforce server-side unit scoping for coordinators.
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
