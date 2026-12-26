import { ApiError, apiClient } from '../../lib/apiClient.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import {
  MAX_SETTING_SEARCH_LENGTH,
  SETTING_KINDS,
  SETTING_STATES,
  SETTING_TYPES,
  deleteSettingResponseSchema,
  environmentSchema,
  isValidSettingKey,
  isValueValidForType,
  settingResponseSchema,
  settingsListResponseSchema,
} from './settingSchemas.js';

const INVALID_SETTINGS_RESPONSE_MESSAGE =
  'Received an invalid settings response from the server.';

function createInvalidSettingsResponseError() {
  return new ApiError(INVALID_SETTINGS_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

function assertValidProjectId(projectId) {
  if (!isValidProjectId(projectId)) {
    throw new ApiError('Invalid project ID format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
}

export function parseSettingsListResponse(response) {
  const result = settingsListResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidSettingsResponseError();
  }
  return result.data.data.settings;
}

export function parseSettingResponse(response) {
  const result = settingResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidSettingsResponseError();
  }
  return result.data.data.setting;
}

export function buildSettingsQuery(filters = {}) {
  const query = {};

  if (typeof filters.search === 'string') {
    const trimmed = filters.search.trim();
    if (trimmed.length > MAX_SETTING_SEARCH_LENGTH) {
      throw new ApiError('Search must not exceed 64 characters', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    if (trimmed !== '') {
      query.search = trimmed;
    }
  }

  if (filters.kind !== undefined && filters.kind !== null) {
    if (!SETTING_KINDS.includes(filters.kind)) {
      throw new ApiError('Kind must be feature_flag or configuration', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    query.kind = filters.kind;
  }

  if (filters.state !== undefined && filters.state !== null && filters.state !== 'all') {
    if (!SETTING_STATES.includes(filters.state)) {
      throw new ApiError('State must be enabled or disabled', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    if (query.kind === 'configuration') {
      throw new ApiError('State filtering is only supported for feature flags', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    const envResult = environmentSchema.safeParse(filters.environment);
    if (!envResult.success) {
      throw new ApiError('Environment is required when filtering by state', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    query.environment = envResult.data;
    query.state = filters.state;
  } else if (filters.environment !== undefined && filters.environment !== null) {
    const envResult = environmentSchema.safeParse(filters.environment);
    if (!envResult.success) {
      throw new ApiError('Environment must be development, staging or production', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    query.environment = envResult.data;
  }

  return query;
}

export async function listSettingsRequest(projectId, filters = {}, options = {}) {
  assertValidProjectId(projectId);
  const query = buildSettingsQuery(filters);

  const response = await apiClient.get(`/projects/${projectId}/settings`, {
    ...options,
    query,
  });
  return parseSettingsListResponse(response);
}

export async function getSettingByKeyRequest(projectId, key, options = {}) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError('Invalid setting key format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.get(`/projects/${projectId}/settings/${key}`, options);
  return parseSettingResponse(response);
}

export async function createFeatureFlagRequest(
  projectId,
  { key, description, confirmProduction },
  options = {},
) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError(
      'Key must start with a lowercase letter and contain only lowercase letters, digits, or underscores (max 64 characters)',
      { status: 400, code: 'VALIDATION_ERROR' },
    );
  }
  if (confirmProduction !== true) {
    throw new ApiError('confirmProduction must be explicitly set to boolean true', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const payload = {
    key,
    kind: 'feature_flag',
    confirmProduction: true,
  };
  if (typeof description === 'string' && description.trim() !== '') {
    payload.description = description.trim();
  }

  const response = await apiClient.post(
    `/projects/${projectId}/settings`,
    payload,
    options,
  );
  return parseSettingResponse(response);
}

export async function createConfigurationRequest(
  projectId,
  { key, type, description, values, confirmProduction },
  options = {},
) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError(
      'Key must start with a lowercase letter and contain only lowercase letters, digits, or underscores (max 64 characters)',
      { status: 400, code: 'VALIDATION_ERROR' },
    );
  }
  if (!SETTING_TYPES.includes(type)) {
    throw new ApiError('Type must be string, number or boolean', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  if (!values || typeof values !== 'object') {
    throw new ApiError('Initial values for all environments are required', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  for (const env of ['development', 'staging', 'production']) {
    if (!isValueValidForType(values[env], type)) {
      throw new ApiError(`Value for ${env} must be a valid ${type}`, {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
  }
  if (confirmProduction !== true) {
    throw new ApiError('confirmProduction must be explicitly set to boolean true', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const payload = {
    key,
    kind: 'configuration',
    type,
    values: {
      development: values.development,
      staging: values.staging,
      production: values.production,
    },
    confirmProduction: true,
  };
  if (typeof description === 'string' && description.trim() !== '') {
    payload.description = description.trim();
  }

  const response = await apiClient.post(
    `/projects/${projectId}/settings`,
    payload,
    options,
  );
  return parseSettingResponse(response);
}

export async function updateSettingValueRequest(
  projectId,
  key,
  { environment, value, type, confirmProduction },
  options = {},
) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError('Invalid setting key format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  const envResult = environmentSchema.safeParse(environment);
  if (!envResult.success) {
    throw new ApiError('Environment must be development, staging or production', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  if (type !== undefined) {
    if (!SETTING_TYPES.includes(type)) {
      throw new ApiError('Type must be string, number or boolean', {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    if (!isValueValidForType(value, type)) {
      throw new ApiError(`Value for ${envResult.data} must be a valid ${type}`, {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
  } else if (
    typeof value !== 'boolean' &&
    typeof value !== 'string' &&
    !(typeof value === 'number' && Number.isFinite(value))
  ) {
    throw new ApiError('Value must be a boolean, string or finite number', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const payload = {
    environment: envResult.data,
    value,
  };

  if (envResult.data === 'production') {
    if (confirmProduction !== true) {
      throw new ApiError(
        'confirmProduction must be explicitly set to boolean true for production updates',
        { status: 400, code: 'VALIDATION_ERROR' },
      );
    }
    payload.confirmProduction = true;
  }

  const response = await apiClient.patch(
    `/projects/${projectId}/settings/${key}/value`,
    payload,
    options,
  );
  return parseSettingResponse(response);
}

export async function updateFlagValueRequest(
  projectId,
  key,
  { environment, value, confirmProduction },
  options = {},
) {
  if (typeof value !== 'boolean') {
    throw new ApiError('Feature flag value must be a boolean', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  return updateSettingValueRequest(
    projectId,
    key,
    { environment, value, type: 'boolean', confirmProduction },
    options,
  );
}

export async function updateSettingDescriptionRequest(
  projectId,
  key,
  description,
  options = {},
) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError('Invalid setting key format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  if (typeof description !== 'string') {
    throw new ApiError('Description must be a string', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  const trimmed = description.trim();
  if (trimmed.length > 500) {
    throw new ApiError('Description must not exceed 500 characters', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.patch(
    `/projects/${projectId}/settings/${key}/description`,
    { description: trimmed },
    options,
  );
  return parseSettingResponse(response);
}

export async function deleteSettingRequest(
  projectId,
  key,
  { confirmProduction },
  options = {},
) {
  assertValidProjectId(projectId);
  if (!isValidSettingKey(key)) {
    throw new ApiError('Invalid setting key format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }
  if (confirmProduction !== true) {
    throw new ApiError('confirmProduction must be explicitly set to boolean true', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.delete(
    `/projects/${projectId}/settings/${key}`,
    { confirmProduction: true },
    options,
  );

  const parsed = deleteSettingResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw createInvalidSettingsResponseError();
  }
  return parsed.data.data;
}
