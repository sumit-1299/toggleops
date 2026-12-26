import mongoose from 'mongoose';

import { ENVIRONMENTS, SETTING_KEY_REGEX } from './Setting.js';

export const AUDIT_ACTIONS = ['created', 'updated', 'deleted'];

const auditLogSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      immutable: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    key: {
      type: String,
      required: true,
      match: SETTING_KEY_REGEX,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      enum: AUDIT_ACTIONS,
      immutable: true,
    },
    environments: {
      type: [String],
      required: true,
      validate: {
        validator: (envs) =>
          Array.isArray(envs) && envs.every((env) => ENVIRONMENTS.includes(env)),
        message: 'Environments must contain only development, staging or production',
      },
      immutable: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
  },
  {
    collection: 'auditlogs',
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
  },
);

auditLogSchema.index({ projectId: 1, createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export default AuditLog;
