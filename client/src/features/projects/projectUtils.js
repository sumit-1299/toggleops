import { ApiError } from '../../lib/apiClient.js';

export function getProjectErrorMessage(error, context = 'load') {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    if (error.isTimeout) {
      return 'The request timed out. Please try again.';
    }
    if (error.code === 'PROJECT_NAME_ALREADY_EXISTS') {
      return 'A project with this name already exists.';
    }
    if (error.code === 'PROJECT_NOT_FOUND') {
      return 'This project does not exist or you do not have access to it.';
    }
    if (error.code === 'VALIDATION_ERROR' && error.message) {
      return error.message;
    }
    if (error.code === 'FORBIDDEN_ORIGIN') {
      return 'Request was blocked due to an invalid browser origin.';
    }
    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (error.status >= 500) {
      return 'The server encountered an error. Please try again shortly.';
    }
    if (error.message) {
      return error.message;
    }
  }

  switch (context) {
    case 'create':
      return 'Unable to create the project right now. Please try again.';
    case 'update':
      return 'Unable to save project changes right now. Please try again.';
    default:
      return 'Unable to load project data right now. Please try again.';
  }
}

export function formatProjectTimestamp(isoString) {
  if (typeof isoString !== 'string') return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
