const DEFAULT_API_BASE_URL = 'http://localhost:5000/api/v1';
const DEFAULT_TIMEOUT_MS = 10000;

export class ApiError extends Error {
  constructor(message, { status = null, code = 'UNKNOWN_ERROR', cause } = {}) {
    super(message, cause !== undefined ? { cause } : undefined);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.isNetworkError = code === 'NETWORK_ERROR';
    this.isTimeout = code === 'TIMEOUT';
    this.isAborted = code === 'ABORTED';
  }
}

export function normalizeBaseUrl(baseUrl) {
  const candidate =
    typeof baseUrl === 'string' && baseUrl.trim() !== ''
      ? baseUrl.trim()
      : DEFAULT_API_BASE_URL;
  return candidate.replace(/\/+$/, '');
}

export function getApiBaseUrl() {
  return normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);
}

function buildUrl(baseUrl, path, query) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);

  if (query && typeof query === 'object') {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function parseErrorPayload(payload, status, statusText) {
  const backendError = payload?.error;
  if (
    backendError &&
    typeof backendError === 'object' &&
    typeof backendError.message === 'string' &&
    backendError.message.trim() !== ''
  ) {
    return {
      code:
        typeof backendError.code === 'string' && backendError.code.trim() !== ''
          ? backendError.code
          : `HTTP_${status}`,
      message: backendError.message,
    };
  }

  return {
    code: `HTTP_${status}`,
    message: statusText || `Request failed with status ${status}`,
  };
}

function combineAbortSignals(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let didTimeout = false;
  let timeoutId = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
      return {
        signal: controller.signal,
        didTimeout: () => false,
        cleanup: () => {},
      };
    }

    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  if (typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort(new DOMException('Request timed out', 'TimeoutError'));
    }, timeoutMs);
  }

  const cleanup = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };

  return {
    signal: controller.signal,
    didTimeout: () => didTimeout,
    cleanup,
  };
}

export function createApiClient({
  baseUrl = getApiBaseUrl(),
  defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl,
} = {}) {
  const resolvedBaseUrl = normalizeBaseUrl(baseUrl);

  async function request(method, path, options = {}) {
    const {
      body,
      query,
      headers: customHeaders,
      signal,
      timeoutMs = defaultTimeoutMs,
    } = options;
    const url = buildUrl(resolvedBaseUrl, path, query);
    const hasBody = body !== undefined;

    const headers = new Headers(customHeaders);
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json');
    }
    if (hasBody && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const {
      signal: combinedSignal,
      didTimeout,
      cleanup,
    } = combineAbortSignals(signal, timeoutMs);

    const activeFetch = fetchImpl ?? globalThis.fetch;

    let response;
    let rawText = '';

    try {
      try {
        response = await activeFetch(url, {
          method,
          credentials: 'include',
          headers,
          body: hasBody ? JSON.stringify(body) : undefined,
          signal: combinedSignal,
        });
      } catch (error) {
        if (didTimeout() || error?.name === 'TimeoutError') {
          throw new ApiError('The request timed out. Please try again.', {
            status: null,
            code: 'TIMEOUT',
            cause: error,
          });
        }

        if (signal?.aborted || error?.name === 'AbortError') {
          throw new ApiError('The request was cancelled.', {
            status: null,
            code: 'ABORTED',
            cause: error,
          });
        }

        throw new ApiError(
          'Unable to reach the server. Check your connection and try again.',
          {
            status: null,
            code: 'NETWORK_ERROR',
            cause: error,
          },
        );
      }

      if (response.status !== 204 && response.status !== 205) {
        try {
          rawText = await response.text();
        } catch (error) {
          if (didTimeout() || error?.name === 'TimeoutError') {
            throw new ApiError('The request timed out. Please try again.', {
              status: null,
              code: 'TIMEOUT',
              cause: error,
            });
          }
          if (signal?.aborted || error?.name === 'AbortError') {
            throw new ApiError('The request was cancelled.', {
              status: null,
              code: 'ABORTED',
              cause: error,
            });
          }
          throw new ApiError('Failed to read the server response.', {
            status: response.status,
            code: 'INVALID_RESPONSE',
            cause: error,
          });
        }
      }
    } finally {
      cleanup();
    }

    const trimmedText = rawText.trim();
    let payload = null;
    let parseFailed = false;

    if (trimmedText !== '') {
      try {
        payload = JSON.parse(trimmedText);
      } catch {
        parseFailed = true;
      }
    }

    if (!response.ok) {
      const { code, message } = parseErrorPayload(
        parseFailed ? null : payload,
        response.status,
        response.statusText,
      );
      throw new ApiError(message, {
        status: response.status,
        code,
      });
    }

    if (parseFailed) {
      throw new ApiError('Received a malformed JSON response from the server.', {
        status: response.status,
        code: 'INVALID_RESPONSE',
      });
    }

    return payload;
  }

  return {
    baseUrl: resolvedBaseUrl,
    request,
    get: (path, options) => request('GET', path, options),
    post: (path, body, options) => request('POST', path, { ...options, body }),
    patch: (path, body, options) => request('PATCH', path, { ...options, body }),
    delete: (path, body, options) =>
      request('DELETE', path, body !== undefined ? { ...options, body } : options),
  };
}

export const apiClient = createApiClient();
