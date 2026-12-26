import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../lib/apiClient.js';

const MAX_QUERY_RETRIES = 1;
const NON_RETRYABLE_STATUS_MIN = 400;
const NON_RETRYABLE_STATUS_MAX = 499;

export function shouldRetryQuery(failureCount, error) {
  if (failureCount >= MAX_QUERY_RETRIES) {
    return false;
  }

  if (error instanceof ApiError) {
    if (error.isAborted || error.code === 'INVALID_RESPONSE') {
      return false;
    }

    if (
      typeof error.status === 'number' &&
      error.status >= NON_RETRYABLE_STATUS_MIN &&
      error.status <= NON_RETRYABLE_STATUS_MAX
    ) {
      return false;
    }
  }

  return true;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        staleTime: 30 * 1000,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
