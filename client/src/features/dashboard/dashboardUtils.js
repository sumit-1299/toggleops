import { ApiError } from '../../lib/apiClient.js';
import { DEFAULT_ENVIRONMENT, ENVIRONMENTS } from './dashboardSchemas.js';

const VALID_ENVIRONMENTS = new Set(ENVIRONMENTS);

const ENV_SHORT_LABELS = {
  development: 'dev',
  staging: 'staging',
  production: 'prod',
};

export function resolveEnvironmentParam(rawValue) {
  if (typeof rawValue === 'string' && VALID_ENVIRONMENTS.has(rawValue)) {
    return rawValue;
  }
  return DEFAULT_ENVIRONMENT;
}

export function getDashboardErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    if (error.isTimeout) {
      return 'The dashboard request timed out. Please try again.';
    }
    if (error.code === 'PROJECT_NOT_FOUND') {
      return 'This project does not exist or you do not have access to it.';
    }
    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (error.status >= 500) {
      return 'The server encountered an error while loading dashboard statistics.';
    }
    if (error.message) {
      return error.message;
    }
  }

  return 'Unable to load dashboard data right now. Please try again.';
}

export function formatActorName(actor) {
  if (!actor) return 'Deleted user';
  if (typeof actor.name === 'string' && actor.name.trim() !== '') {
    return actor.name.trim();
  }
  if (typeof actor.email === 'string' && actor.email.trim() !== '') {
    return actor.email.trim();
  }
  return 'Unknown user';
}

export function formatSettingValue(value) {
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'string') {
    return value === '' ? '""' : JSON.stringify(value);
  }
  return '—';
}

export function formatDescriptionValue(value) {
  if (typeof value !== 'string' || value === '') {
    return '(empty)';
  }
  return JSON.stringify(value);
}

export function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (typeof isoString !== 'string') return '—';
  const dateMs = Date.parse(isoString);
  if (Number.isNaN(dateMs)) return '—';

  const diffSeconds = Math.round((nowMs - dateMs) / 1000);
  if (diffSeconds < 0) {
    return 'Just now';
  }
  if (diffSeconds < 45) {
    return 'Just now';
  }

  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d ago`;
  }

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(dateMs));
}

export function formatExactTimestamp(isoString) {
  if (typeof isoString !== 'string') return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
}

export function getChangeSummaryItems(event) {
  const { action, environments, before, after } = event;

  if (action === 'created') {
    if (!after) {
      return [{ label: 'Created', value: 'Setting created' }];
    }

    if (after.kind === 'feature_flag') {
      return [{ label: 'Initial state', value: 'all environments false' }];
    }

    return ENVIRONMENTS.map((env) => ({
      label: ENV_SHORT_LABELS[env],
      value: formatSettingValue(after.values[env]),
    }));
  }

  if (action === 'deleted') {
    if (!before) {
      return [{ label: 'Deleted', value: 'Removed across all environments' }];
    }

    return ENVIRONMENTS.map((env) => ({
      label: ENV_SHORT_LABELS[env],
      before: formatSettingValue(before.values[env]),
      after: null,
    }));
  }

  // Updated action
  const items = [];

  if (environments.length === 0 && before && after) {
    items.push({
      label: 'description',
      before: formatDescriptionValue(before.description),
      after: formatDescriptionValue(after.description),
    });
    return items;
  }

  if (before && after) {
    for (const env of environments) {
      items.push({
        label: ENV_SHORT_LABELS[env] ?? env,
        before: formatSettingValue(before.values[env]),
        after: formatSettingValue(after.values[env]),
      });
    }

    if (before.description !== after.description && items.length === 0) {
      items.push({
        label: 'description',
        before: formatDescriptionValue(before.description),
        after: formatDescriptionValue(after.description),
      });
    }
  }

  return items;
}
