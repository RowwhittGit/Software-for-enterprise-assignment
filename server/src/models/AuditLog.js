/**
 * Purpose: AuditLog model schema for tracking administrative actions for accountability
 */

const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  // Administrator who performed the action
  admin: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Admin reference is required'],
  },
  // Action identifier (e.g. UPDATE_ROLE, UPDATE_STATUS, FORCE_LOGOUT, DELETE_SCORE)
  action: {
    type: String,
    required: [true, 'Action is required'],
    enum: {
      values: ['UPDATE_ROLE', 'UPDATE_STATUS', 'FORCE_LOGOUT', 'DELETE_SCORE'],
      message: 'Invalid audit action',
    },
  },
  // Type of entity affected by the action
  targetType: {
    type: String,
    required: [true, 'Target type is required'],
    enum: {
      values: ['user', 'score'],
      message: 'Target type must be user or score',
    },
  },
  // ID of the affected document
  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    required: [true, 'Target ID is required'],
  },
  // Human-readable summary of what changed
  details: {
    type: String,
    required: [true, 'Audit details are required'],
    maxlength: 300,
  },
  // Timestamp when the administrative action occurred
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Descending index on createdAt for fast newest-first audit log pagination
auditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

module.exports = AuditLog;
