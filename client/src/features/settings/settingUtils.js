import { ApiError } from '../../lib/apiClient.js';
import { MAX_SETTING_SEARCH_LENGTH } from './settingSchemas.js';

const VALID_STATE_FILTERS = new Set(['all', 'enabled', 'disabled']);

export function resolveStateFilterParam(rawValue) {
  if (typeof rawValue === 'string' && VALID_STATE_FILTERS.has(rawValue)) {
    return rawValue;
  }
  return 'all';
}

export function resolveSearchParam(rawValue) {
  if (typeof rawValue !== 'string') return '';
  return rawValue.trim().slice(0, MAX_SETTING_SEARCH_LENGTH);
}

export function getSettingErrorMessage(error, context = 'settings') {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    if (error.isTimeout) {
      return 'The request timed out. Please try again.';
    }
    if (error.code === 'SETTING_KEY_ALREADY_EXISTS') {
      return 'A flag or configuration with this key already exists in this project.';
    }
    if (error.code === 'PROJECT_NOT_FOUND') {
      return 'This project does not exist or you do not have access to it.';
    }
    if (error.code === 'SETTING_NOT_FOUND') {
      return 'This setting does not exist in the selected project.';
    }
    if (error.code === 'FORBIDDEN_ORIGIN') {
      return 'Request was blocked due to an invalid browser origin.';
    }
    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (error.status >= 500) {
      return `The server encountered an error while loading ${context}.`;
    }
    if (error.message) {
      return error.message;
    }
  }

  return `Unable to load ${context} right now. Please try again.`;
}
