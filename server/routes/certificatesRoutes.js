const express = require('express');
const router = express.Router();
const certificatesController = require('../controllers/certificatesController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard);

// Volunteer self-service certificates
router.get('/my', requireRole('volunteer'), certificatesController.listMyCertificates);
router.post('/claim/event/:eventId', requireRole('volunteer'), csrfProtection, certificatesController.claimEventCertificate);
router.post('/claim/completion', requireRole('volunteer'), csrfProtection, certificatesController.claimCompletionCertificate);

// Coordinator & Admin certificate issuance
router.get('/manage', requireRole('admin', 'coordinator'), scopeToUnit, certificatesController.manageCertificates);
router.post('/issue/event/:eventId', requireRole('admin', 'coordinator'), scopeToUnit, csrfProtection, certificatesController.bulkIssueEventCertificates);
router.post('/issue/completion', requireRole('admin', 'coordinator'), scopeToUnit, csrfProtection, certificatesController.bulkIssueCompletionCertificates);
router.post('/:id/email', requireRole('admin', 'coordinator'), scopeToUnit, csrfProtection, certificatesController.emailSingleCertificate);

// Download certificate PDF (role-checked inside controller)
router.get('/:id/download', requireRole('admin', 'coordinator', 'volunteer'), certificatesController.downloadCertificatePdf);

module.exports = router;
