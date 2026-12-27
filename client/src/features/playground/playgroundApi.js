import { ApiError, apiClient } from '../../lib/apiClient.js';
import { environmentSchema } from '../dashboard/dashboardSchemas.js';
import { isValidProjectId } from '../projects/projectSchemas.js';
import { SETTING_KEY_REGEX } from '../settings/settingSchemas.js';
import { CONFIG_REQUEST_TIMEOUT_MS, createNullProtoMap } from './playgroundDefaults.js';

const INVALID_CONFIG_RESPONSE_MESSAGE =
  'Received an invalid configuration response from the server.';

function createInvalidConfigResponseError() {
  return new ApiError(INVALID_CONFIG_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function validateFlagMap(rawFlags) {
  if (!isPlainObject(rawFlags)) {
    return null;
  }

  const entries = [];
  for (const key of Object.keys(rawFlags)) {
    if (!SETTING_KEY_REGEX.test(key)) {
      return null;
    }
    const value = rawFlags[key];
    if (typeof value !== 'boolean') {
      return null;
    }
    entries.push([key, value]);
  }

  return createNullProtoMap(entries);
}

function validateSettingMap(rawSettings) {
  if (!isPlainObject(rawSettings)) {
    return null;
  }

  const entries = [];
  for (const key of Object.keys(rawSettings)) {
    if (!SETTING_KEY_REGEX.test(key)) {
      return null;
    }
    const value = rawSettings[key];
    const isValidType =
      typeof value === 'boolean' ||
      typeof value === 'string' ||
      (typeof value === 'number' && Number.isFinite(value));
    if (!isValidType) {
      return null;
    }
    entries.push([key, value]);
  }

  return createNullProtoMap(entries);
}

export function parseConsumerConfigResponse(response) {
  if (!isPlainObject(response) || response.success !== true) {
    throw createInvalidConfigResponseError();
  }

  const { data } = response;
  if (!isPlainObject(data)) {
    throw createInvalidConfigResponseError();
  }

  const dataKeys = Object.keys(data);
  if (
    dataKeys.length !== 2 ||
    !Object.hasOwn(data, 'flags') ||
    !Object.hasOwn(data, 'settings')
  ) {
    throw createInvalidConfigResponseError();
  }

  const flags = validateFlagMap(data.flags);
  const settings = validateSettingMap(data.settings);
  if (!flags || !settings) {
    throw createInvalidConfigResponseError();
  }

  return { flags, settings };
}

export async function getConsumerConfigRequest(projectId, environment, options = {}) {
  if (!isValidProjectId(projectId)) {
    throw new ApiError('Invalid project ID format', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  if (!environmentSchema.safeParse(environment).success) {
    throw new ApiError('Environment must be development, staging or production', {
      status: 400,
      code: 'VALIDATION_ERROR',
    });
  }

  const response = await apiClient.get(`/projects/${projectId}/config`, {
    signal: options.signal,
    timeoutMs: options.timeoutMs ?? CONFIG_REQUEST_TIMEOUT_MS,
    query: { environment },
  });

  return parseConsumerConfigResponse(response);
}
