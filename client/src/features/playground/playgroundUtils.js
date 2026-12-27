import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from '../auth/authKeys.js';
import { clearSessionState } from '../auth/authUtils.js';

export function handlePlaygroundUnauthorized(error, queryClient, expectedUserId) {
  if (error instanceof ApiError && error.status === 401) {
    if (!expectedUserId) return;
    if (queryClient.getQueryData(authKeys.me())?.id !== expectedUserId) return;
    clearSessionState(queryClient);
  }
}

export function countOwnKeys(map) {
  if (!map || typeof map !== 'object') return 0;
  return Object.keys(map).length;
}

export function formatConfigJson(config) {
  if (!config || typeof config !== 'object') {
    return JSON.stringify({ flags: {}, settings: {} }, null, 2);
  }
  return JSON.stringify(
    {
      flags: config.flags ?? {},
      settings: config.settings ?? {},
    },
    null,
    2,
  );
}

export function getPlaygroundErrorMessage(error) {
  if (error instanceof ApiError) {
    if (error.code === 'SIMULATED_OUTAGE') {
      return 'API outage simulation is active. No requests are being sent to the server.';
    }
    if (error.isNetworkError) {
      return 'Unable to reach the configuration API.';
    }
    if (error.isTimeout) {
      return 'Configuration request timed out after 5 seconds.';
    }
    if (error.code === 'INVALID_RESPONSE') {
      return 'Received a malformed configuration response from the server.';
    }
    if (error.code === 'PROJECT_NOT_FOUND' || error.status === 404) {
      return 'This project does not exist or you do not have access to it.';
    }
    if (error.status === 403) {
      return 'Access to this project configuration was denied.';
    }
    if (error.status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (typeof error.status === 'number' && error.status >= 500) {
      return 'The configuration API returned a server error.';
    }
    if (error.message) {
      return error.message;
    }
  }

  return 'Unable to load runtime configuration right now.';
}
