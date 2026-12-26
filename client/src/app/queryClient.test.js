import { ApiError } from '../lib/apiClient.js';
import { createQueryClient, shouldRetryQuery } from './queryClient.js';

describe('queryClient retry defaults', () => {
  it('does not retry validation, authorization, or client errors', () => {
    for (const status of [400, 401, 403, 404, 409, 422]) {
      const error = new ApiError('Client error', { status, code: 'CLIENT_ERROR' });
      expect(shouldRetryQuery(0, error)).toBe(false);
    }
  });

  it('does not retry aborted or malformed responses', () => {
    expect(
      shouldRetryQuery(0, new ApiError('Aborted', { status: null, code: 'ABORTED' })),
    ).toBe(false);
    expect(
      shouldRetryQuery(
        0,
        new ApiError('Malformed', { status: 200, code: 'INVALID_RESPONSE' }),
      ),
    ).toBe(false);
  });

  it('retries transient server/network failures at most once', () => {
    const serverError = new ApiError('Unavailable', {
      status: 503,
      code: 'INTERNAL_SERVER_ERROR',
    });
    expect(shouldRetryQuery(0, serverError)).toBe(true);
    expect(shouldRetryQuery(1, serverError)).toBe(false);

    const networkError = new ApiError('Network down', {
      status: null,
      code: 'NETWORK_ERROR',
    });
    expect(shouldRetryQuery(0, networkError)).toBe(true);
    expect(shouldRetryQuery(1, networkError)).toBe(false);
  });

  it('disables automatic retries for mutations', () => {
    const client = createQueryClient();
    expect(client.getDefaultOptions().mutations.retry).toBe(false);
  });
});
