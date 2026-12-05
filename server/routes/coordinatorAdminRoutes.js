const express = require('express');
const router = express.Router();
const coordinatorAdminController = require('../controllers/coordinatorAdminController');
const { requireAuth, mustChangePasswordGuard, requireRole } = require('../middleware/authMiddleware');
const { csrfProtection } = require('../middleware/csrfMiddleware');

router.use(requireAuth, mustChangePasswordGuard, requireRole('admin'));

router.get('/', coordinatorAdminController.listCoordinators);
router.post('/', csrfProtection, coordinatorAdminController.createCoordinator);
router.put('/:id', csrfProtection, coordinatorAdminController.updateCoordinator);
router.patch('/:id/status', csrfProtection, coordinatorAdminController.updateCoordinatorStatus);
router.post('/:id/reset-password', csrfProtection, coordinatorAdminController.resetCoordinatorPassword);
router.delete('/:id', csrfProtection, coordinatorAdminController.deleteCoordinator);

module.exports = router;
