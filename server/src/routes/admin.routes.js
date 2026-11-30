/**
 * Purpose: Admin API routes protected by authentication and admin role verification
 */

const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');

// Protect every route in this router: first verify JWT, then verify live DB role === 'admin'
router.use(requireAuth, requireRole('admin'));

// GET /api/admin/stats - platform overview statistics
router.get('/stats', adminController.getStats);

// GET /api/admin/users - paginated user list with search
router.get('/users', adminController.listUsers);

// PATCH /api/admin/users/:id/role - promote or demote user role
router.patch('/users/:id/role', adminController.updateUserRole);

// PATCH /api/admin/users/:id/status - enable or disable user account
router.patch('/users/:id/status', adminController.updateUserStatus);

// POST /api/admin/users/:id/logout - revoke all refresh tokens for a user
router.post('/users/:id/logout', adminController.forceLogoutUser);

// GET /api/admin/scores - paginated list of recent scores
router.get('/scores', adminController.listScores);

// DELETE /api/admin/scores/:id - delete a score and recalculate user highScore
router.delete('/scores/:id', adminController.deleteScore);

// GET /api/admin/audit-logs - paginated administrative audit trail
router.get('/audit-logs', adminController.listAuditLogs);

module.exports = router;
