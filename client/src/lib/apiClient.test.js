import { ApiError, createApiClient } from '../lib/apiClient.js';

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}

describe('apiClient', () => {
  it('always sends credentials: "include" and parses JSON responses', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({
        success: true,
        data: { user: { id: 'u1', email: 'dev@example.com' } },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1/',
      fetchImpl: mockFetch,
    });

    const result = await client.get('/auth/me');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:5000/api/v1/auth/me');
    expect(options.method).toBe('GET');
    expect(options.credentials).toBe('include');
    expect(result).toEqual({
      success: true,
      data: { user: { id: 'u1', email: 'dev@example.com' } },
    });
  });

  it('serializes JSON bodies for POST, PATCH, and DELETE and appends query params', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }, { status: 201 }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    await client.post('/projects', { name: 'Demo' });
    await client.patch('/projects/p1/settings/dark_mode/value', {
      environment: 'staging',
      value: true,
    });
    await client.delete('/projects/p1/settings/dark_mode', {
      confirmProduction: true,
    });
    await client.get('/projects/p1/settings', {
      query: { environment: 'staging', state: 'enabled', empty: '' },
    });

    const [postUrl, postOpts] = mockFetch.mock.calls[0];
    expect(postUrl).toBe('http://localhost:5000/api/v1/projects');
    expect(postOpts.method).toBe('POST');
    expect(postOpts.headers.get('Content-Type')).toBe('application/json');
    expect(postOpts.body).toBe(JSON.stringify({ name: 'Demo' }));

    const [, patchOpts] = mockFetch.mock.calls[1];
    expect(patchOpts.method).toBe('PATCH');
    expect(patchOpts.credentials).toBe('include');

    const [, deleteOpts] = mockFetch.mock.calls[2];
    expect(deleteOpts.method).toBe('DELETE');
    expect(deleteOpts.body).toBe(JSON.stringify({ confirmProduction: true }));

    const [getUrl] = mockFetch.mock.calls[3];
    expect(getUrl).toBe(
      'http://localhost:5000/api/v1/projects/p1/settings?environment=staging&state=enabled',
    );
  });

  it('throws structured ApiError preserving backend status, code, and message', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          },
        },
        { status: 401 },
      ),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    await expect(
      client.post('/auth/login', { email: 'a@b.com', password: 'wrong' }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password',
    });
  });

  it('handles empty 204 responses safely', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    const result = await client.delete('/projects/p1/settings/old_flag');
    expect(result).toBeNull();
  });

  it('handles malformed JSON success responses with INVALID_RESPONSE error', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response('not valid json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    await expect(client.get('/health')).rejects.toMatchObject({
      name: 'ApiError',
      status: 200,
      code: 'INVALID_RESPONSE',
    });
  });

  it('handles network failures cleanly', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    try {
      await client.get('/health');
      expect.fail('Expected ApiError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBeNull();
      expect(error.code).toBe('NETWORK_ERROR');
      expect(error.isNetworkError).toBe(true);
    }
  });

  it('aborts with TIMEOUT when request exceeds timeoutMs', async () => {
    const mockFetch = vi.fn((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    try {
      await client.get('/health', { timeoutMs: 20 });
      expect.fail('Expected timeout ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.code).toBe('TIMEOUT');
      expect(error.isTimeout).toBe(true);
      expect(error.status).toBeNull();
    }
  });

  it('aborts with ABORTED when caller cancels via AbortSignal', async () => {
    const controller = new AbortController();
    const mockFetch = vi.fn((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    const client = createApiClient({
      baseUrl: 'http://localhost:5000/api/v1',
      fetchImpl: mockFetch,
    });

    const requestPromise = client.get('/projects', { signal: controller.signal });
    controller.abort();

    try {
      await requestPromise;
      expect.fail('Expected aborted ApiError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.code).toBe('ABORTED');
      expect(error.isAborted).toBe(true);
      expect(error.status).toBeNull();
    }
  });
});
