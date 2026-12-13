const express = require('express');
const router = express.Router();
const odController = require('../controllers/odController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard);

// Admin OD Management Endpoints
router.get('/admin/events', requireRole('admin'), odController.listSelectableEvents);
router.get(
  '/admin/events/:eventId/eligibility',
  requireRole('admin'),
  odController.getEventEligibility
);
router.get('/admin/windows', requireRole('admin'), odController.listAdminWindows);
router.post('/admin/windows', requireRole('admin'), csrfProtection, odController.createOdWindow);
router.put('/admin/windows/:id', requireRole('admin'), csrfProtection, odController.updateOdWindow);
router.patch(
  '/admin/windows/:id/status',
  requireRole('admin'),
  csrfProtection,
  odController.updateOdWindowStatus
);
router.delete('/admin/windows/:id', requireRole('admin'), csrfProtection, odController.deleteOdWindow);
router.get('/admin/applications', requireRole('admin'), odController.listAdminApplications);
router.post('/admin/applications', requireRole('admin'), csrfProtection, odController.createAdminOdApplication);
router.patch(
  '/admin/applications/bulk-decision',
  requireRole('admin'),
  csrfProtection,
  odController.decideBulkOdApplications
);
router.post(
  '/admin/applications/bulk-delete',
  requireRole('admin'),
  csrfProtection,
  odController.deleteBulkOdApplications
);
router.patch(
  '/admin/applications/:id/decision',
  requireRole('admin'),
  csrfProtection,
  odController.decideOdApplication
);
router.put(
  '/admin/applications/:id',
  requireRole('admin'),
  csrfProtection,
  odController.updateOdApplication
);
router.delete(
  '/admin/applications/:id',
  requireRole('admin'),
  csrfProtection,
  odController.deleteOdApplication
);

// Volunteer OD Endpoints
router.get('/volunteer/opportunities', requireRole('volunteer'), odController.listVolunteerOpportunities);
router.post(
  '/volunteer/windows/:windowId/apply',
  requireRole('volunteer'),
  csrfProtection,
  odController.applyForOd
);

module.exports = router;
