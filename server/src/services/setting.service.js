import mongoose from 'mongoose';

import Project from '../models/Project.js';
import Setting, { ENVIRONMENTS } from '../models/Setting.js';
import AuditLog from '../models/AuditLog.js';
import {
  validateCreateConfigurationInput,
  validateCreateFeatureFlagInput,
  validateDeleteSettingInput,
  validateListSettingsQuery,
  validateProjectId,
  validateSettingKey,
  validateUpdateSettingDescriptionInput,
  validateUpdateSettingValueInput,
  validateValueForType,
} from '../validators/setting.validator.js';
import AppError from '../utils/AppError.js';

const PROJECT_NOT_FOUND_MESSAGE = 'Project not found';
const SETTING_NOT_FOUND_MESSAGE = 'Setting not found';
const DUPLICATE_KEY_MESSAGE = 'A setting with this key already exists in this project';

const ENVIRONMENT_UPDATE_PATHS = Object.freeze(
  Object.assign(Object.create(null), {
    development: 'values.development',
    staging: 'values.staging',
    production: 'values.production',
  }),
);

function toIsoOrValue(value) {
  return value instanceof Date ? value.toISOString() : value;
}

export function toPublicSetting(setting) {
  return {
    id: String(setting._id),
    projectId: String(setting.projectId),
    key: setting.key,
    kind: setting.kind,
    type: setting.type,
    description: setting.description ?? '',
    values: {
      development: setting.values.development,
      staging: setting.values.staging,
      production: setting.values.production,
    },
    createdAt: toIsoOrValue(setting.createdAt),
    updatedAt: toIsoOrValue(setting.updatedAt),
  };
}

export function toSettingSnapshot(setting) {
  return {
    key: setting.key,
    kind: setting.kind,
    type: setting.type,
    description: setting.description ?? '',
    values: {
      development: setting.values.development,
      staging: setting.values.staging,
      production: setting.values.production,
    },
  };
}

async function verifyProjectOwnership(ownerId, projectId, session = null) {
  const query = Project.findOne({ _id: projectId, ownerId }).select('_id');

  if (session) {
    query.session(session);
  }

  const project = await query.lean();

  if (!project) {
    throw new AppError(PROJECT_NOT_FOUND_MESSAGE, 404, 'PROJECT_NOT_FOUND');
  }

  return project;
}

async function runInTransaction(work) {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      result = undefined;
      result = await work(session);
    });

    return result;
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(DUPLICATE_KEY_MESSAGE, 409, 'SETTING_KEY_ALREADY_EXISTS');
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

async function createSettingWithAudit(actorId, projectId, settingData) {
  return runInTransaction(async (session) => {
    await verifyProjectOwnership(actorId, projectId, session);

    const existing = await Setting.findOne({ projectId, key: settingData.key })
      .select('_id')
      .session(session)
      .lean();

    if (existing) {
      throw new AppError(DUPLICATE_KEY_MESSAGE, 409, 'SETTING_KEY_ALREADY_EXISTS');
    }

    const [created] = await Setting.create([settingData], { session });

    await AuditLog.create(
      [
        {
          projectId,
          actorId,
          key: created.key,
          action: 'created',
          environments: [...ENVIRONMENTS],
          before: null,
          after: toSettingSnapshot(created),
        },
      ],
      { session },
    );

    return toPublicSetting(created);
  });
}

export async function createFeatureFlag(actorId, rawProjectId, payload) {
  const projectId = validateProjectId(rawProjectId);
  const input = validateCreateFeatureFlagInput(payload);

  return createSettingWithAudit(actorId, projectId, {
    projectId,
    key: input.key,
    kind: 'feature_flag',
    type: 'boolean',
    description: input.description ?? '',
    values: {
      development: false,
      staging: false,
      production: false,
    },
  });
}

export async function createConfigurationSetting(actorId, rawProjectId, payload) {
  const projectId = validateProjectId(rawProjectId);
  const input = validateCreateConfigurationInput(payload);

  return createSettingWithAudit(actorId, projectId, {
    projectId,
    key: input.key,
    kind: 'configuration',
    type: input.type,
    description: input.description ?? '',
    values: {
      development: input.values.development,
      staging: input.values.staging,
      production: input.values.production,
    },
  });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listProjectSettings(actorId, rawProjectId, rawQuery = {}) {
  const projectId = validateProjectId(rawProjectId);
  const filters = validateListSettingsQuery(rawQuery);
  await verifyProjectOwnership(actorId, projectId);

  const filter = { projectId };

  if (filters.search) {
    filter.key = { $regex: escapeRegex(filters.search), $options: 'i' };
  }

  if (filters.state !== undefined) {
    filter.kind = 'feature_flag';
    const envPath = ENVIRONMENT_UPDATE_PATHS[filters.environment];
    filter[envPath] = filters.state === 'enabled';
  } else if (filters.kind !== undefined) {
    filter.kind = filters.kind;
  }

  const settings = await Setting.find(filter)
    .select('_id projectId key kind type description values createdAt updatedAt')
    .sort({ key: 1 })
    .lean();

  return settings.map(toPublicSetting);
}

export async function getProjectSetting(actorId, rawProjectId, rawKey) {
  const projectId = validateProjectId(rawProjectId);
  const key = validateSettingKey(rawKey);
  await verifyProjectOwnership(actorId, projectId);

  const setting = await Setting.findOne({ projectId, key })
    .select('_id projectId key kind type description values createdAt updatedAt')
    .lean();

  if (!setting) {
    throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
  }

  return toPublicSetting(setting);
}

export async function updateSettingValue(actorId, rawProjectId, rawKey, payload) {
  const projectId = validateProjectId(rawProjectId);
  const key = validateSettingKey(rawKey);
  const input = validateUpdateSettingValueInput(payload);
  const updatePath = ENVIRONMENT_UPDATE_PATHS[input.environment];

  return runInTransaction(async (session) => {
    await verifyProjectOwnership(actorId, projectId, session);

    const existing = await Setting.findOne({ projectId, key })
      .select('_id projectId key kind type description values createdAt updatedAt')
      .session(session)
      .lean();

    if (!existing) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    validateValueForType(input.value, existing.type, `Value for ${input.environment}`);

    if (existing.values[input.environment] === input.value) {
      return toPublicSetting(existing);
    }

    const beforeSnapshot = toSettingSnapshot(existing);

    const updated = await Setting.findOneAndUpdate(
      { _id: existing._id, projectId },
      { $set: { [updatePath]: input.value } },
      { returnDocument: 'after', runValidators: true, session },
    )
      .select('_id projectId key kind type description values createdAt updatedAt')
      .lean();

    if (!updated) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    await AuditLog.create(
      [
        {
          projectId,
          actorId,
          key: updated.key,
          action: 'updated',
          environments: [input.environment],
          before: beforeSnapshot,
          after: toSettingSnapshot(updated),
        },
      ],
      { session },
    );

    return toPublicSetting(updated);
  });
}

export async function updateSettingDescription(actorId, rawProjectId, rawKey, payload) {
  const projectId = validateProjectId(rawProjectId);
  const key = validateSettingKey(rawKey);
  const input = validateUpdateSettingDescriptionInput(payload);

  return runInTransaction(async (session) => {
    await verifyProjectOwnership(actorId, projectId, session);

    const existing = await Setting.findOne({ projectId, key })
      .select('_id projectId key kind type description values createdAt updatedAt')
      .session(session)
      .lean();

    if (!existing) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    const currentDescription = existing.description ?? '';
    if (currentDescription === input.description) {
      return toPublicSetting(existing);
    }

    const beforeSnapshot = toSettingSnapshot(existing);

    const updated = await Setting.findOneAndUpdate(
      { _id: existing._id, projectId },
      { $set: { description: input.description } },
      { returnDocument: 'after', runValidators: true, session },
    )
      .select('_id projectId key kind type description values createdAt updatedAt')
      .lean();

    if (!updated) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    await AuditLog.create(
      [
        {
          projectId,
          actorId,
          key: updated.key,
          action: 'updated',
          environments: [],
          before: beforeSnapshot,
          after: toSettingSnapshot(updated),
        },
      ],
      { session },
    );

    return toPublicSetting(updated);
  });
}

export async function deleteSetting(actorId, rawProjectId, rawKey, payload) {
  const projectId = validateProjectId(rawProjectId);
  const key = validateSettingKey(rawKey);
  validateDeleteSettingInput(payload);

  return runInTransaction(async (session) => {
    await verifyProjectOwnership(actorId, projectId, session);

    const existing = await Setting.findOne({ projectId, key })
      .select('_id projectId key kind type description values createdAt updatedAt')
      .session(session)
      .lean();

    if (!existing) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    const beforeSnapshot = toSettingSnapshot(existing);

    const deleted = await Setting.findOneAndDelete(
      { _id: existing._id, projectId },
      { session },
    ).lean();

    if (!deleted) {
      throw new AppError(SETTING_NOT_FOUND_MESSAGE, 404, 'SETTING_NOT_FOUND');
    }

    await AuditLog.create(
      [
        {
          projectId,
          actorId,
          key: existing.key,
          action: 'deleted',
          environments: [...ENVIRONMENTS],
          before: beforeSnapshot,
          after: null,
        },
      ],
      { session },
    );

    return {
      key: existing.key,
      projectId,
    };
  });
}
