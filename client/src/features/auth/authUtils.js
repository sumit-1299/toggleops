import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from './authKeys.js';

const AUTH_PAGES = new Set(['/login', '/register']);

export function getSafeReturnTo(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string') return fallback;

  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }

  let parsed;
  try {
    parsed = new URL(trimmed, 'http://toggleops.local');
  } catch {
    return fallback;
  }

  if (parsed.origin !== 'http://toggleops.local') {
    return fallback;
  }

  if (AUTH_PAGES.has(parsed.pathname)) {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function clearProtectedQueries(queryClient) {
  queryClient.removeQueries({
    predicate: (query) => query.queryKey[0] !== authKeys.all[0],
  });
}

export function clearSessionState(queryClient) {
  clearProtectedQueries(queryClient);
  queryClient.setQueryData(authKeys.me(), null);
}

export function getAuthErrorMessage(error, context = 'login') {
  if (error instanceof ApiError) {
    if (error.isNetworkError) {
      return 'Unable to reach the server. Check your connection and try again.';
    }
    if (error.isTimeout) {
      return 'The request timed out. Please try again.';
    }
    if (error.code === 'INVALID_CREDENTIALS') {
      return 'Invalid email or password.';
    }
    if (error.code === 'EMAIL_ALREADY_EXISTS') {
      return 'An account with this email already exists.';
    }
    if (error.code === 'FORBIDDEN_ORIGIN') {
      return 'Request was blocked due to an invalid browser origin.';
    }
    if (error.code === 'VALIDATION_ERROR' && error.message) {
      return error.message;
    }
    if (error.status === 401 && context === 'login') {
      return 'Invalid email or password.';
    }
    if (error.status >= 500) {
      return 'The server encountered an error. Please try again shortly.';
    }
    if (error.message) {
      return error.message;
    }
  }

  return context === 'register'
    ? 'Unable to create your account right now. Please try again.'
    : 'Unable to sign in right now. Please try again.';
}
