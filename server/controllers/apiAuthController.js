const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const UserModel = require('../models/userModel');
const AdminModel = require('../models/adminModel');
const NotificationModel = require('../models/notificationModel');
const { logAudit } = require('../utils/auditLogger');
const { clearAuthCookies } = require('../middleware/authMiddleware');
const {
  sendOTPEmail,
  sendLoginOTPEmail,
  sendLoginNotificationEmail
} = require('../utils/emailService');
const {
  getTelegramConfig,
  sendTelegramLoginOtp
} = require('../utils/telegramService');

async function deliverOtpWithOptionalTelegram({ userId, otpCode, label, sendEmailFn }) {
  let emailErr = null;
  let emailSent = false;
  let telegramSent = false;

  const tgConfig = getTelegramConfig();
  const tgUsers = tgConfig.configured
    ? await NotificationModel.getTelegramLinkedUsers([userId]).catch(() => [])
    : [];
  const tgChatId = tgUsers[0]?.telegram_chat_id || null;

  const [emailRes, tgRes] = await Promise.allSettled([
    sendEmailFn(),
    tgChatId ? sendTelegramLoginOtp(tgChatId, otpCode, label) : Promise.resolve({ ok: false, skipped: true })
  ]);

  if (emailRes.status === 'fulfilled') {
    emailSent = true;
  } else {
    emailErr = emailRes.reason;
  }

  if (tgRes.status === 'fulfilled' && tgRes.value?.ok) {
    telegramSent = true;
  }

  return { emailSent, telegramSent, emailErr };
}

function toSessionUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username,
    role: user.role,
    unit_number: user.unit_number || null,
    status: user.status,
    mustChangePassword: !!user.must_change_password
  };
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

// Always route 2FA and password-reset OTPs to the account's registered email.
function getOtpRecipient(accountEmail) {
  return String(accountEmail || '').trim().toLowerCase();
}

function isStrongPassword(pw) {
  return (
    typeof pw === 'string' &&
    pw.length >= 8 &&
    /[A-Z]/.test(pw) &&
    /[a-z]/.test(pw) &&
    /[0-9]/.test(pw)
  );
}

function syncLegacyAdminSession(req, sessionUser) {
  if (sessionUser.role === 'admin') {
    req.session.admin = {
      id: sessionUser.id,
      username: sessionUser.username || sessionUser.email,
      fullName: sessionUser.name,
      email: sessionUser.email,
      role: 'admin',
      mustChangePassword: sessionUser.mustChangePassword
    };
  }
}

exports.login = async (req, res) => {
  const { identifier, email, username, password } = req.body || {};
  const loginId = (identifier || email || username || '').trim();

  if (!loginId || !password) {
    return res.status(400).json({
      success: false,
      error: 'Please enter both email/username and password.'
    });
  }

  try {
    const user = await UserModel.findByIdentifier(loginId);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Your account is currently inactive. Please contact the NSS Administrator.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid credentials.' });
    }

    // Volunteers log in directly with email + password (no OTP)
    if (user.role === 'volunteer') {
      const sessionUser = toSessionUser(user);
      req.session.user = sessionUser;
      req.session.lastActivity = Date.now();
      delete req.session.admin;
      delete req.session.pendingAuth;

      return req.session.save(async (err) => {
        if (err) {
          return res.status(500).json({ success: false, error: 'Session initialization failed.' });
        }
        try {
          await UserModel.updateLastLogin(user.id);
          await logAudit('VOLUNTEER_LOGIN', user.email, `Volunteer logged in (${user.unit_number || 'N/A'})`);
        } catch (e) {}

        return res.json({
          success: true,
          otpRequired: false,
          user: sessionUser
        });
      });
    }

    // Admin & Coordinator: check 5-minute trusted device cookie
    const deviceToken = req.cookies ? req.cookies.nss_trusted_device : null;
    const isTrusted = await AdminModel.isDeviceTrusted(user.id, deviceToken);

    if (isTrusted) {
      const sessionUser = toSessionUser(user);
      req.session.user = sessionUser;
      req.session.lastActivity = Date.now();
      syncLegacyAdminSession(req, sessionUser);
      delete req.session.pendingAuth;

      return req.session.save(async (err) => {
        if (err) {
          return res.status(500).json({ success: false, error: 'Session initialization failed.' });
        }
        try {
          await UserModel.updateLastLogin(user.id);
          await logAudit(
            'LOGIN_TRUSTED_DEVICE',
            user.username || user.email,
            `${user.role} logged in via 5-minute trusted device`
          );
        } catch (e) {}

        return res.json({
          success: true,
          otpRequired: false,
          user: sessionUser
        });
      });
    }

    // Generate 6-digit 2FA OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otpRecipient = getOtpRecipient(user.email);

    await AdminModel.saveOTP(user.id, otpRecipient, otpCode, expiresAt);

    req.session.pendingAuth = {
      userId: user.id,
      name: user.name,
      email: user.email,
      otpEmail: otpRecipient,
      username: user.username,
      role: user.role,
      unit_number: user.unit_number || null,
      status: user.status,
      mustChangePassword: !!user.must_change_password
    };

    const otpDelivery = await deliverOtpWithOptionalTelegram({
      userId: user.id,
      otpCode,
      label: user.username || user.name,
      sendEmailFn: () => sendLoginOTPEmail(otpRecipient, otpCode, user.username || user.name)
    });

    if (!otpDelivery.emailSent && !otpDelivery.telegramSent) {
      console.error('API Login OTP Email Error:', otpDelivery.emailErr?.message || 'OTP delivery failed');
      return res.status(503).json({
        success: false,
        error:
          'Unable to send login OTP email because the mail server rejected credentials or is unavailable. Please update the Gmail App Password (GMAIL_PASS) in server/Vercel settings.'
      });
    }

    return req.session.save((err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Session initialization failed.' });
      }
      return res.json({
        success: true,
        otpRequired: true,
        emailHint: maskEmail(otpRecipient),
        telegramSent: otpDelivery.telegramSent,
        message: otpDelivery.telegramSent
          ? 'A 6-digit login verification OTP has been sent to your registered email and linked Telegram.'
          : 'A 6-digit login verification OTP has been sent to your registered email.'
      });
    });
  } catch (err) {
    console.error('API Login Error:', err);
    return res.status(500).json({
      success: false,
      error: 'Login failed due to a server error. Please try again.'
    });
  }
};

exports.verifyLoginOtp = async (req, res) => {
  if (!req.session || !req.session.pendingAuth) {
    return res.status(400).json({
      success: false,
      error: 'Login session expired. Please enter your credentials again.'
    });
  }

  const { otp_code } = req.body || {};
  const pending = req.session.pendingAuth;

  if (!otp_code || String(otp_code).trim().length !== 6) {
    return res.status(400).json({
      success: false,
      error: 'Please enter the 6-digit OTP code sent to your email.'
    });
  }

  try {
    const otpTargetEmail = pending.otpEmail || getOtpRecipient(pending.email);
    const validOtp = await AdminModel.verifyOTP(otpTargetEmail, String(otp_code).trim());
    if (!validOtp) {
      return res.status(400).json({
        success: false,
        error: 'Invalid or expired OTP code. Please check your email or request a new OTP.'
      });
    }

    await AdminModel.markOTPUsed(validOtp.id);

    const sessionUser = {
      id: pending.userId,
      name: pending.name,
      email: pending.email,
      username: pending.username,
      role: pending.role,
      unit_number: pending.unit_number,
      status: pending.status,
      mustChangePassword: pending.mustChangePassword
    };

    req.session.user = sessionUser;
    req.session.lastActivity = Date.now();
    syncLegacyAdminSession(req, sessionUser);
    delete req.session.pendingAuth;

    const newDeviceToken = crypto.randomBytes(32).toString('hex');
    const deviceExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    try {
      await AdminModel.saveTrustedDevice(pending.userId, newDeviceToken, deviceExpiresAt);
      res.cookie('nss_trusted_device', newDeviceToken, {
        maxAge: 5 * 60 * 1000,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.COOKIE_SECURE === 'true'
      });
    } catch (dErr) {
      console.error('Trusted device error:', dErr.message);
    }

    return req.session.save(async (err) => {
      if (err) {
        return res.status(500).json({ success: false, error: 'Session initialization failed.' });
      }

      try {
        await UserModel.updateLastLogin(pending.userId);
        await logAudit('LOGIN_2FA_SUCCESS', pending.username || pending.email, `${pending.role} logged in via 2FA Email OTP`);
        sendLoginNotificationEmail(pending.otpEmail || getOtpRecipient(pending.email), {
          username: pending.username || pending.name,
          ip: req.ip,
          userAgent: req.get('User-Agent') || 'Unknown'
        }).catch(() => {});
      } catch (e) {}

      return res.json({
        success: true,
        user: sessionUser
      });
    });
  } catch (err) {
    console.error('API Verify Login OTP Error:', err);
    return res.status(500).json({ success: false, error: 'OTP verification failed.' });
  }
};

exports.resendLoginOtp = async (req, res) => {
  if (!req.session || !req.session.pendingAuth) {
    return res.status(400).json({
      success: false,
      error: 'Login session expired. Please log in again.'
    });
  }

  const pending = req.session.pendingAuth;
  const otpTargetEmail = pending.otpEmail || getOtpRecipient(pending.email);
  try {
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await AdminModel.saveOTP(pending.userId, otpTargetEmail, otpCode, expiresAt);
    const otpDelivery = await deliverOtpWithOptionalTelegram({
      userId: pending.userId,
      otpCode,
      label: pending.username || pending.name,
      sendEmailFn: () => sendLoginOTPEmail(otpTargetEmail, otpCode, pending.username || pending.name)
    });

    if (!otpDelivery.emailSent && !otpDelivery.telegramSent) {
      console.error('API Resend Login OTP Email Error:', otpDelivery.emailErr?.message || 'OTP delivery failed');
      return res.status(503).json({
        success: false,
        error:
          'Unable to send login OTP email because mail server credentials were rejected. Please update GMAIL_PASS in environment settings.'
      });
    }

    return res.json({
      success: true,
      emailHint: maskEmail(otpTargetEmail),
      telegramSent: otpDelivery.telegramSent,
      message: otpDelivery.telegramSent
        ? 'A new 6-digit login OTP has been sent to your registered email and Telegram.'
        : 'A new 6-digit login OTP has been sent to your registered email.'
    });
  } catch (err) {
    console.error('API Resend Login OTP Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to resend OTP.' });
  }
};

exports.logout = async (req, res) => {
  const actor = req.session?.user?.username || req.session?.user?.email || req.session?.admin?.username || 'Unknown';
  const deviceToken = req.cookies ? req.cookies.nss_trusted_device : null;

  if (deviceToken) {
    try {
      await AdminModel.revokeTrustedDevice(deviceToken);
    } catch (e) {}
  }

  try {
    await logAudit('LOGOUT', actor, 'User logged out');
  } catch (e) {}

  if (req.session) {
    delete req.session.user;
    delete req.session.admin;
    delete req.session.pendingAuth;
    delete req.session.pendingLogin;
    return req.session.destroy(() => {
      clearAuthCookies(res);
      return res.json({ success: true });
    });
  }

  clearAuthCookies(res);
  return res.json({ success: true });
};

exports.me = async (req, res) => {
  try {
    const freshUser = await UserModel.findById(req.user.id);
    if (!freshUser || freshUser.status !== 'active') {
      return res.status(401).json({ success: false, error: 'Account unavailable.' });
    }
    const sessionUser = toSessionUser(freshUser);
    req.session.user = sessionUser;
    syncLegacyAdminSession(req, sessionUser);
    return res.json({ success: true, user: sessionUser });
  } catch (err) {
    console.error('API /me Error:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to load profile.' });
  }
};

exports.changePassword = async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body || {};

  if (!current_password || !new_password || !confirm_password) {
    return res.status(400).json({
      success: false,
      error: 'Please fill in Current Password, New Password, and Confirm Password.'
    });
  }

  if (!isStrongPassword(new_password)) {
    return res.status(400).json({
      success: false,
      error: 'New password must be at least 8 characters and include uppercase, lowercase, and a number.'
    });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({
      success: false,
      error: 'New password and confirmation do not match.'
    });
  }

  try {
    const userRecord = await UserModel.findById(req.user.id);
    if (!userRecord) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    const isMatch = await bcrypt.compare(current_password, userRecord.password_hash);
    if (!isMatch) {
      return res.status(400).json({ success: false, error: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await UserModel.updatePassword(userRecord.id, newHash, true);

    req.session.user = {
      ...req.session.user,
      mustChangePassword: false
    };
    syncLegacyAdminSession(req, req.session.user);

    try {
      await UserModel.invalidateOtherSessions(req.sessionID, userRecord.id);
      await require('../config/redis').invalidateUserCache(userRecord.id);
      await require('../utils/syncState').bumpSyncVersion();
      await logAudit('PASSWORD_CHANGE', userRecord.email, `${userRecord.role} updated password`);
    } catch (e) {}

    return req.session.save(() =>
      res.json({
        success: true,
        user: req.session.user,
        message: 'Password changed successfully.'
      })
    );
  } catch (err) {
    console.error('API Change Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to update password.' });
  }
};

exports.forgotPassword = async (req, res) => {
  const targetEmail = (req.body?.email || '').trim().toLowerCase();
  if (!targetEmail) {
    return res.status(400).json({ success: false, error: 'Please enter your registered email address.' });
  }

  try {
    const user = await UserModel.findByEmail(targetEmail);
    if (!user || user.status !== 'active') {
      return res.status(404).json({
        success: false,
        error: 'No active account found with that email address.'
      });
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const otpRecipient = getOtpRecipient(targetEmail);

    await AdminModel.saveOTP(user.id, otpRecipient, otpCode, expiresAt);
    const otpDelivery = await deliverOtpWithOptionalTelegram({
      userId: user.id,
      otpCode,
      label: user.name || user.username || targetEmail,
      sendEmailFn: () => sendOTPEmail(otpRecipient, otpCode)
    });

    if (!otpDelivery.emailSent && !otpDelivery.telegramSent) {
      console.error('API Forgot Password Email Error:', otpDelivery.emailErr?.message || 'OTP delivery failed');
      return res.status(503).json({
        success: false,
        error:
          'Unable to send password reset OTP email because mail server credentials were rejected. Please update GMAIL_PASS in environment settings.'
      });
    }

    return res.json({
      success: true,
      telegramSent: otpDelivery.telegramSent,
      message: otpDelivery.telegramSent
        ? `A 6-digit password reset OTP has been sent to ${maskEmail(otpRecipient)} and your linked Telegram.`
        : `A 6-digit password reset OTP has been sent to ${maskEmail(otpRecipient)}.`
    });
  } catch (err) {
    console.error('API Forgot Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to send OTP email.' });
  }
};

exports.resetPassword = async (req, res) => {
  const { email, otp_code, new_password, confirm_password } = req.body || {};
  const cleanEmail = (email || '').trim().toLowerCase();

  if (!cleanEmail || !otp_code || !new_password || !confirm_password) {
    return res.status(400).json({
      success: false,
      error: 'Email, OTP code, new password, and confirmation are required.'
    });
  }

  if (!isStrongPassword(new_password)) {
    return res.status(400).json({
      success: false,
      error: 'New password must be at least 8 characters and include uppercase, lowercase, and a number.'
    });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({
      success: false,
      error: 'New password and confirmation do not match.'
    });
  }

  try {
    const otpTargetEmail = getOtpRecipient(cleanEmail);
    const validOtp = await AdminModel.verifyOTP(otpTargetEmail, String(otp_code).trim());
    if (!validOtp) {
      return res.status(400).json({
        success: false,
        error: 'Invalid or expired OTP code. Please request a new OTP.'
      });
    }

    const user = await UserModel.findByEmail(cleanEmail);
    if (!user) {
      return res.status(404).json({ success: false, error: 'Account not found.' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await UserModel.updatePassword(user.id, newHash, true);
    await AdminModel.markOTPUsed(validOtp.id);
    await require('../config/redis').invalidateUserCache(user.id).catch(() => {});
    await require('../utils/syncState').bumpSyncVersion().catch(() => {});

    try {
      await logAudit('PASSWORD_RESET_OTP', cleanEmail, `${user.role} password reset via OTP`);
    } catch (e) {}

    return res.json({
      success: true,
      message: 'Your password has been reset successfully. Please log in.'
    });
  } catch (err) {
    console.error('API Reset Password Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset password.' });
  }
};
