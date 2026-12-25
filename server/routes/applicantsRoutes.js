const express = require('express');
const router = express.Router();
const applicantsController = require('../controllers/applicantsController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole,
  scopeToUnit
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');
const upload = require('../middleware/uploadMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'), scopeToUnit);

router.get('/', applicantsController.listApplicants);
router.post('/', upload.handleCertificateUpload, csrfProtection, applicantsController.createApplicant);
router.get('/export/excel', applicantsController.exportExcel);
router.post('/bulk-status', csrfProtection, applicantsController.bulkUpdateStatus);

router.get('/:id', applicantsController.getApplicant);
router.put('/:id', upload.handleCertificateUpload, csrfProtection, applicantsController.updateApplicant);
router.delete('/:id', requireRole('admin'), csrfProtection, applicantsController.deleteApplicant);

router.post('/:id/status', csrfProtection, applicantsController.updateStatus);
router.patch('/:id/account-status', csrfProtection, applicantsController.updateVolunteerAccountStatus);
router.post('/:id/resend-credentials', csrfProtection, applicantsController.resendCredentials);
router.get('/:id/pdf', applicantsController.downloadPdf);
router.get('/:id/certificate', applicantsController.downloadCertificate);

module.exports = router;
