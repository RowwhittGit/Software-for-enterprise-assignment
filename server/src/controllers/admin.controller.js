/**
 * Assisted by Antigravity
 * Purpose: Admin controller handlers for managing users, scores, sessions, and platform stats
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Score = require('../models/Score');
const RefreshToken = require('../models/RefreshToken');
const GameSession = require('../models/GameSession');
const AuditLog = require('../models/AuditLog');
const leaderboardEvents = require('../services/leaderboardEvents');
const { fetchTopLeaderboard } = require('./score.controller');

const ALLOWED_ROLES = ['user', 'admin'];
const ALLOWED_STATUSES = ['active', 'disabled'];

/**
 * Escapes special regular expression characters in user input so that
 * search queries cannot trigger ReDoS or unexpected regex matching.
 *
 * @param {string} str
 * @returns {string}
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Parses pagination parameters with safe defaults and bounds.
 *
 * @param {object} query - req.query
 * @returns {{ page: number, limit: number, skip: number }}
 */
function parsePagination(query) {
  const rawPage = parseInt(query.page, 10);
  const rawLimit = parseInt(query.limit, 10);

  const page = !isNaN(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = !isNaN(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 10;
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

/**
 * Records an administrative action in the AuditLog collection.
 * Wrapped in try/catch so audit persistence issues are logged clearly.
 */
async function recordAuditLog(adminId, action, targetType, targetId, details) {
  try {
    await AuditLog.create({
      admin: adminId,
      action,
      targetType,
      targetId,
      details,
    });
  } catch (err) {
    console.error('AuditLog write error:', err.message);
  }
}

/**
 * GET /api/admin/stats
 * Returns high-level platform metrics for the admin dashboard overview cards.
 */
async function getStats(req, res) {
  try {
    const [totalUsers, disabledUsers, totalGames, activeSessions, topUser] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: 'disabled' }),
      Score.countDocuments(),
      GameSession.countDocuments({ status: 'active' }),
      User.findOne().sort({ highScore: -1 }).select('highScore username').lean(),
    ]);

    return res.status(200).json({
      stats: {
        totalUsers,
        activeUsers: totalUsers - disabledUsers,
        disabledUsers,
        totalGames,
        activeSessions,
        topScore: topUser ? topUser.highScore || 0 : 0,
        topPlayer: topUser ? topUser.username : null,
      },
    });
  } catch (error) {
    console.error('Admin stats error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve admin statistics' });
  }
}

/**
 * GET /api/admin/users?search=&page=&limit=
 * Returns a paginated list of users (newest first) with gamesPlayed count.
 * Never returns passwordHash or token data.
 */
async function listUsers(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const filter = {};
    if (search.length > 0) {
      const safePattern = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ username: safePattern }, { email: safePattern }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('_id username email role status highScore createdAt')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    // Aggregate Score counts in a single grouped query rather than N+1 queries
    const userIds = users.map((u) => u._id);
    const scoreCounts = userIds.length > 0
      ? await Score.aggregate([
          { $match: { user: { $in: userIds } } },
          { $group: { _id: '$user', count: { $sum: 1 } } },
        ])
      : [];

    const countByUserId = new Map();
    for (const entry of scoreCounts) {
      countByUserId.set(entry._id.toString(), entry.count);
    }

    // Apply defaults manually for legacy user documents missing role/status
    const formattedUsers = users.map((u) => ({
      id: u._id,
      username: u.username,
      email: u.email,
      role: u.role || 'user',
      status: u.status || 'active',
      highScore: u.highScore || 0,
      createdAt: u.createdAt,
      gamesPlayed: countByUserId.get(u._id.toString()) || 0,
    }));

    return res.status(200).json({
      users: formattedUsers,
      page,
      limit,
      total,
    });
  } catch (error) {
    console.error('Admin listUsers error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve users' });
  }
}

/**
 * PATCH /api/admin/users/:id/role
 * Body: { role: 'user' | 'admin' }
 * Rules: an admin cannot change their own role, and the last remaining admin
 * can never be demoted (prevents accidental lockout of all admin access).
 */
async function updateUserRole(req, res) {
  try {
    const { id } = req.params;
    const { role } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    if (!ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ error: "Role must be 'user' or 'admin'" });
    }

    // Prevent an admin from changing their own role
    if (req.currentUser._id.toString() === id) {
      return res.status(400).json({ error: 'You cannot change your own role' });
    }

    const targetUser = await User.findById(id).select('-passwordHash');
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const currentRole = targetUser.role || 'user';

    // Protect the last remaining admin from being demoted
    if (currentRole === 'admin' && role === 'user') {
      const adminCount = await User.countDocuments({ role: 'admin' });
      if (adminCount <= 1) {
        return res.status(400).json({ error: 'Cannot demote the last remaining admin' });
      }
    }

    targetUser.role = role;
    await targetUser.save();

    await recordAuditLog(
      req.currentUser._id,
      'UPDATE_ROLE',
      'user',
      targetUser._id,
      `Changed ${targetUser.username} role from ${currentRole} to ${role}`
    );

    return res.status(200).json({
      message: 'User role updated',
      user: {
        id: targetUser._id,
        username: targetUser.username,
        email: targetUser.email,
        role: targetUser.role,
        status: targetUser.status || 'active',
        highScore: targetUser.highScore || 0,
        createdAt: targetUser.createdAt,
      },
    });
  } catch (error) {
    console.error('Admin updateUserRole error:', error.message);
    return res.status(500).json({ error: 'Failed to update user role' });
  }
}

/**
 * PATCH /api/admin/users/:id/status
 * Body: { status: 'active' | 'disabled' }
 * Rules: an admin cannot disable themselves. Disabling a user also revokes all
 * their refresh tokens and deletes any active game sessions immediately.
 */
async function updateUserStatus(req, res) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Status must be 'active' or 'disabled'" });
    }

    if (req.currentUser._id.toString() === id && status === 'disabled') {
      return res.status(400).json({ error: 'You cannot disable your own account' });
    }

    const targetUser = await User.findById(id).select('-passwordHash');
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const previousStatus = targetUser.status || 'active';
    targetUser.status = status;
    await targetUser.save();

    if (status === 'disabled') {
      // Terminate all refresh sessions and active games for the disabled user
      await Promise.all([
        RefreshToken.deleteMany({ user: targetUser._id }),
        GameSession.deleteMany({ user: targetUser._id, status: 'active' }),
      ]);
    }

    await recordAuditLog(
      req.currentUser._id,
      'UPDATE_STATUS',
      'user',
      targetUser._id,
      `Changed ${targetUser.username} status from ${previousStatus} to ${status}`
    );

    return res.status(200).json({
      message: `User account ${status}`,
      user: {
        id: targetUser._id,
        username: targetUser.username,
        email: targetUser.email,
        role: targetUser.role || 'user',
        status: targetUser.status,
        highScore: targetUser.highScore || 0,
        createdAt: targetUser.createdAt,
      },
    });
  } catch (error) {
    console.error('Admin updateUserStatus error:', error.message);
    return res.status(500).json({ error: 'Failed to update user status' });
  }
}

/**
 * POST /api/admin/users/:id/logout
 * Forces logout for a user by deleting all their RefreshToken documents.
 */
async function forceLogoutUser(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    const targetUser = await User.findById(id).select('_id username');
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const result = await RefreshToken.deleteMany({ user: targetUser._id });

    await recordAuditLog(
      req.currentUser._id,
      'FORCE_LOGOUT',
      'user',
      targetUser._id,
      `Forced logout for ${targetUser.username} (${result.deletedCount} session(s) revoked)`
    );

    return res.status(200).json({
      message: `Revoked ${result.deletedCount} active session(s) for ${targetUser.username}`,
      revokedCount: result.deletedCount,
    });
  } catch (error) {
    console.error('Admin forceLogoutUser error:', error.message);
    return res.status(500).json({ error: 'Failed to force logout user' });
  }
}

/**
 * GET /api/admin/scores?page=&limit=
 * Returns recent score records (newest first) with player username.
 */
async function listScores(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [scores, total] = await Promise.all([
      Score.find()
        .populate('user', 'username')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Score.countDocuments(),
    ]);

    const formattedScores = scores.map((s) => ({
      id: s._id,
      username: s.user && s.user.username ? s.user.username : 'Deleted User',
      score: s.score,
      difficulty: s.difficulty,
      correctAnswers: s.correctAnswers,
      createdAt: s.createdAt,
    }));

    return res.status(200).json({
      scores: formattedScores,
      page,
      limit,
      total,
    });
  } catch (error) {
    console.error('Admin listScores error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve scores' });
  }
}

/**
 * DELETE /api/admin/scores/:id
 * Deletes a score record, recalculates that user's highScore from their remaining
 * scores (0 if none remain), and broadcasts an updated leaderboard over SSE.
 */
async function deleteScore(req, res) {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid score ID format' });
    }

    const deletedScore = await Score.findByIdAndDelete(id);
    if (!deletedScore) {
      return res.status(404).json({ error: 'Score record not found' });
    }

    // Recalculate the owning user's highScore from their remaining scores
    const topRemaining = await Score.findOne({ user: deletedScore.user })
      .sort({ score: -1 })
      .select('score')
      .lean();

    const newHighScore = topRemaining ? topRemaining.score : 0;
    const updatedUser = await User.findByIdAndUpdate(
      deletedScore.user,
      { highScore: newHighScore },
      { new: true }
    ).select('username');

    const ownerName = updatedUser ? updatedUser.username : deletedScore.user.toString();
    await recordAuditLog(
      req.currentUser._id,
      'DELETE_SCORE',
      'score',
      deletedScore._id,
      `Deleted ${deletedScore.score} pts (${deletedScore.difficulty}) score for ${ownerName}`
    );

    // Notify connected SSE clients so the live leaderboard reflects the removal
    try {
      const updatedLeaderboard = await fetchTopLeaderboard();
      leaderboardEvents.broadcast('leaderboard', { leaderboard: updatedLeaderboard });
    } catch (broadcastErr) {
      console.warn('Failed to broadcast leaderboard after score deletion:', broadcastErr.message);
    }

    return res.status(200).json({
      message: 'Score deleted and player high score recalculated',
      recalculatedHighScore: newHighScore,
    });
  } catch (error) {
    console.error('Admin deleteScore error:', error.message);
    return res.status(500).json({ error: 'Failed to delete score' });
  }
}

/**
 * GET /api/admin/audit-logs?page=&limit=
 * Returns paginated audit log entries (newest first) with admin username.
 */
async function listAuditLogs(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const [logs, total] = await Promise.all([
      AuditLog.find()
        .populate('admin', 'username')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(),
    ]);

    const formattedLogs = logs.map((log) => ({
      id: log._id,
      adminUsername: log.admin && log.admin.username ? log.admin.username : 'Unknown Admin',
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      details: log.details,
      createdAt: log.createdAt,
    }));

    return res.status(200).json({
      logs: formattedLogs,
      page,
      limit,
      total,
    });
  } catch (error) {
    console.error('Admin listAuditLogs error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve audit logs' });
  }
}

module.exports = {
  getStats,
  listUsers,
  updateUserRole,
  updateUserStatus,
  forceLogoutUser,
  listScores,
  deleteScore,
  listAuditLogs,
};
