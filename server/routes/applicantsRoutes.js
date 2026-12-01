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

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin', 'coordinator'), scopeToUnit);

router.get('/', applicantsController.listApplicants);
router.get('/export/excel', applicantsController.exportExcel);
router.post('/bulk-status', csrfProtection, applicantsController.bulkUpdateStatus);

router.get('/:id', applicantsController.getApplicant);
router.put('/:id', csrfProtection, applicantsController.updateApplicant);
router.delete('/:id', requireRole('admin'), csrfProtection, applicantsController.deleteApplicant);

router.post('/:id/status', csrfProtection, applicantsController.updateStatus);
router.post('/:id/resend-credentials', csrfProtection, applicantsController.resendCredentials);
router.get('/:id/pdf', applicantsController.downloadPdf);
router.get('/:id/certificate', applicantsController.downloadCertificate);

module.exports = router;
