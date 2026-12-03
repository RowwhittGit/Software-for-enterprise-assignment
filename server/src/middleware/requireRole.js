/**
 * Assisted by Antigravity
 * Purpose: Role-based authorization middleware for protecting admin routes
 *
 * WHY we re-load the user from the database on every request instead of
 * trusting the role stored in the JWT access token:
 *
 * JWTs are stateless — once issued, the payload cannot be changed until the
 * token expires (default 15 minutes). If an admin demotes or disables a user,
 * a JWT-trusted role would still grant access until expiry. By querying MongoDB
 * on each protected request we ensure role changes and account disabling take
 * effect immediately on admin routes.
 *
 * Trade-off: this adds one database query per admin-protected request. That is
 * acceptable because admin routes are low-traffic compared to gameplay routes.
 * Regular (non-admin) routes still use the stateless JWT via requireAuth and
 * do NOT pay this cost — the worst case there is that a disabled user can keep
 * calling non-admin endpoints until their 15-minute access token expires, at
 * which point the refresh endpoint will reject them.
 */

const User = require('../models/User');

/**
 * Returns Express middleware that only allows users whose current database
 * role is in the given allowedRoles list.
 *
 * Must run AFTER requireAuth so that req.user.userId is available.
 *
 * On success, attaches the fresh user document to req.currentUser so
 * downstream handlers can use it without an extra DB query.
 *
 * @param  {...string} allowedRoles - e.g. 'admin' or 'user', 'admin'
 * @returns {Function} Express middleware
 */
function requireRole(...allowedRoles) {
  return async function (req, res, next) {
    try {
      // Load the user fresh from the database to get the real-time role/status
      const user = await User.findById(req.user.userId).select('-passwordHash');

      // User deleted or not found
      if (!user) {
        return res.status(403).json({ error: 'Access denied. User not found.' });
      }

      // Existing users without a status field are treated as "active"
      const currentStatus = user.status || 'active';
      if (currentStatus === 'disabled') {
        return res.status(403).json({ error: 'Your account has been disabled. Contact an administrator.' });
      }

      // Existing users without a role field are treated as "user"
      const currentRole = user.role || 'user';
      if (!allowedRoles.includes(currentRole)) {
        return res.status(403).json({ error: 'Access denied. Insufficient permissions.' });
      }

      // Attach fresh user document for downstream handlers (avoids extra query)
      req.currentUser = user;

      next();
    } catch (error) {
      console.error('Role check error:', error.message);
      res.status(500).json({ error: 'Authorization check failed' });
    }
  };
}

module.exports = requireRole;
