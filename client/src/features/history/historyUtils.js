import { ApiError } from '../../lib/apiClient.js';
import {
  ALLOWED_PAGE_SIZES,
  DEFAULT_HISTORY_LIMIT,
  DEFAULT_HISTORY_PAGE,
} from './historySchemas.js';

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const ALLOWED_LIMIT_SET = new Set(ALLOWED_PAGE_SIZES);
const ENV_LIST = ['development', 'staging', 'production'];

export function resolvePageParam(rawValue, limit = DEFAULT_HISTORY_LIMIT) {
  if (typeof rawValue !== 'string' || !POSITIVE_INT_REGEX.test(rawValue)) {
    return DEFAULT_HISTORY_PAGE;
  }
  const parsed = Number(rawValue);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return DEFAULT_HISTORY_PAGE;
  }
  if (!Number.isSafeInteger((parsed - 1) * limit)) {
    return DEFAULT_HISTORY_PAGE;
  }
  return parsed;
}

export function resolveLimitParam(rawValue) {
  if (typeof rawValue !== 'string' || !POSITIVE_INT_REGEX.test(rawValue)) {
    return DEFAULT_HISTORY_LIMIT;
  }
  const parsed = Number(rawValue);
  if (!ALLOWED_LIMIT_SET.has(parsed)) {
    return DEFAULT_HISTORY_LIMIT;
  }
  return parsed;
}

export function getHistoryErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    if (error.isTimeout) {
      return 'The history request timed out. Please try again.';
    }
    if (error.code === 'PROJECT_NOT_FOUND') {
      return 'This project does not exist or you do not have access to it.';
    }
    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (error.status >= 500) {
      return 'The server encountered an error while loading audit history.';
    }
    if (error.message) {
      return error.message;
    }
  }

  return 'Unable to load audit history right now. Please try again.';
}

export function getEventKindAndType(event) {
  const snapshot = event.after ?? event.before;
  if (!snapshot) {
    return { kind: null, type: null };
  }
  return { kind: snapshot.kind, type: snapshot.type };
}

export function getUpdatedFieldChanges(event) {
  const { before, after } = event;
  if (!before || !after) {
    return [];
  }

  const changes = [];

  if (before.description !== after.description) {
    changes.push({
      field: 'description',
      label: 'Description',
      before: before.description,
      after: after.description,
      isDescription: true,
    });
  }

  for (const env of ENV_LIST) {
    if (before.values[env] !== after.values[env]) {
      changes.push({
        field: env,
        label: env,
        before: before.values[env],
        after: after.values[env],
        type: after.type,
        kind: after.kind,
        isDescription: false,
      });
    }
  }

  return changes;
}
