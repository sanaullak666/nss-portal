const express = require('express');
const router = express.Router();
const aiAssistantController = require('../controllers/aiAssistantController');
const {
  requireAuth,
  mustChangePasswordGuard,
  requireRole
} = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');
const { aiAssistantLimiter } = require('../middleware/rateLimiter');

// Strict Admin-Only access across every AI Assistant route (403 for coordinators & volunteers)
router.use(requireAuth, mustChangePasswordGuard, requireRole('admin'));

router.get('/status', aiAssistantController.getStatus);
router.get('/conversations', aiAssistantController.listConversations);
router.post('/conversations', csrfProtection, aiAssistantController.createConversation);
router.get('/conversations/:id', aiAssistantController.getConversation);
router.patch('/conversations/:id', csrfProtection, aiAssistantController.renameConversation);
router.delete('/conversations/:id', csrfProtection, aiAssistantController.deleteConversation);
router.delete('/conversations/:id/messages', csrfProtection, aiAssistantController.clearConversation);

router.post('/chat', aiAssistantLimiter, csrfProtection, aiAssistantController.chat);

router.post('/reports/generate', aiAssistantLimiter, csrfProtection, aiAssistantController.generateReport);
router.post('/reports/export/pdf', aiAssistantLimiter, csrfProtection, aiAssistantController.exportReportPdf);
router.post('/reports/export/excel', aiAssistantLimiter, csrfProtection, aiAssistantController.exportReportExcel);

module.exports = router;
