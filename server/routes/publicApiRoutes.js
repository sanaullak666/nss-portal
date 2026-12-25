const express = require('express');
const router = express.Router();
const publicApiController = require('../controllers/publicApiController');
const certificatesController = require('../controllers/certificatesController');
const volunteerProfileController = require('../controllers/volunteerProfileController');
const legacyController = require('../controllers/legacyController');
const upload = require('../middleware/uploadMiddleware');
const { validateRegistrationApi } = require('../middleware/validationMiddleware');
const {
  registrationLimiter,
  trackingLimiter,
  pdfLimiter,
  legacyLookupLimiter,
  otpLimiter
} = require('../middleware/rateLimiter');
const { csrfProtection } = require('../middleware/csrfMiddleware');

const setNoCache = (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
};

// CSRF Token endpoint for SPA
router.get('/csrf-token', setNoCache, publicApiController.getCsrfToken);

// Public form constants & portal status
router.get('/constants', setNoCache, publicApiController.getConstants);

// Public registration submission (multipart + magic-byte validation + rate limit)
router.post(
  '/register',
  registrationLimiter,
  (req, res, next) => {
    upload.single('certificate')(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          error: err.message || 'File upload failed. Ensure file size is within 150 KB (PDF, JPG, JPEG, PNG).',
          errors: [{ param: 'certificate', msg: err.message || 'Invalid certificate file.' }]
        });
      }

      if (req.file) {
        const magicCheck = upload.validateUploadedFileMagicBytes(req.file);
        if (!magicCheck.valid) {
          return res.status(400).json({
            success: false,
            error: magicCheck.message,
            errors: [{ param: 'certificate', msg: magicCheck.message }]
          });
        }
        req.file.mimetype = magicCheck.detectedMime;
      }

      next();
    });
  },
  validateRegistrationApi,
  publicApiController.register
);

// Public registration confirmation summary
router.get('/registration/:id', setNoCache, publicApiController.getRegistrationSummary);

// Public 2-step status tracking & PDF receipt download
router.post('/track', setNoCache, trackingLimiter, csrfProtection, publicApiController.trackRegistration);
router.get('/track/:registrationId/pdf', setNoCache, pdfLimiter, publicApiController.downloadTrackedPdf);

// Public certificate & volunteer ID verification
router.get('/verify/:code', setNoCache, certificatesController.verifyPublicCertificate);
router.get('/verify-volunteer/:regCode', setNoCache, volunteerProfileController.verifyPublicVolunteerId);

// Legacy 2026-2028 PU NSS UID verification and self-claim endpoints
router.post('/legacy/lookup', setNoCache, legacyLookupLimiter, csrfProtection, legacyController.lookupLegacyUid);
router.post('/legacy/send-otp', setNoCache, otpLimiter, csrfProtection, legacyController.sendLegacyClaimOtp);
router.post('/legacy/verify-otp', setNoCache, otpLimiter, csrfProtection, legacyController.verifyLegacyClaimOtp);
router.post('/legacy/claim', setNoCache, registrationLimiter, csrfProtection, legacyController.claimLegacyUid);

module.exports = router;
