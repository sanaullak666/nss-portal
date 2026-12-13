const express = require('express');
const router = express.Router();
const apiAuthController = require('../controllers/apiAuthController');
const { requireAuth } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');
const { loginLimiter, volunteerLoginLimiter, otpLimiter } = require('../middleware/rateLimiter');

const setNoCache = (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
};

router.use(setNoCache);

router.post('/login', loginLimiter, csrfProtection, apiAuthController.login);
router.post('/volunteer-login', volunteerLoginLimiter, csrfProtection, apiAuthController.volunteerLogin);
router.post('/coordinator-login', loginLimiter, csrfProtection, apiAuthController.coordinatorLogin);
router.post('/admin-login', loginLimiter, csrfProtection, apiAuthController.adminLogin);
router.post('/verify-login-otp', otpLimiter, csrfProtection, apiAuthController.verifyLoginOtp);
router.post('/resend-login-otp', otpLimiter, csrfProtection, apiAuthController.resendLoginOtp);
router.post('/logout', csrfProtection, apiAuthController.logout);

router.get('/me', requireAuth, apiAuthController.me);
router.post('/change-password', requireAuth, csrfProtection, apiAuthController.changePassword);

router.post('/forgot-password', otpLimiter, csrfProtection, apiAuthController.forgotPassword);
router.post('/reset-password', otpLimiter, csrfProtection, apiAuthController.resetPassword);

module.exports = router;
