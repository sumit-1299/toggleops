import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from '../auth/authKeys.js';
import {
  getConsumerConfigRequest,
  parseConsumerConfigResponse,
} from './playgroundApi.js';
import { createDefaultSnapshot, createNullProtoMap } from './playgroundDefaults.js';
import {
  isClientOrAuthError,
  isOutageError,
  resolveCheckoutPreviewValues,
  resolveConsumerConfigState,
} from './playgroundFallback.js';
import { playgroundKeys } from './playgroundKeys.js';
import {
  countOwnKeys,
  formatConfigJson,
  handlePlaygroundUnauthorized,
} from './playgroundUtils.js';

const PROJECT_ID = '607f1f77bcf86cd7994390aa';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('playgroundApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests environment-scoped config with credentials included and parses valid response', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: {
          flags: { dark_mode: true, maintenance_mode: false },
          settings: {
            welcome_message: '',
            payment_timeout: 0,
            show_payment_banner: false,
          },
        },
      }),
    );

    const result = await getConsumerConfigRequest(PROJECT_ID, 'staging');
    expect(Object.getPrototypeOf(result.flags)).toBeNull();
    expect(Object.getPrototypeOf(result.settings)).toBeNull();
    expect(result.flags.dark_mode).toBe(true);
    expect(result.flags.maintenance_mode).toBe(false);
    expect(result.settings.welcome_message).toBe('');
    expect(result.settings.payment_timeout).toBe(0);
    expect(result.settings.show_payment_banner).toBe(false);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(`/projects/${PROJECT_ID}/config?environment=staging`);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
  });

  it('safely handles constructor and prototype keys as own properties', () => {
    const rawJson = JSON.parse(
      '{"success":true,"data":{"flags":{"constructor":true,"prototype":false},"settings":{"constructor":"safe","prototype":0}}}',
    );

    const parsed = parseConsumerConfigResponse(rawJson);
    expect(Object.hasOwn(parsed.flags, 'constructor')).toBe(true);
    expect(Object.hasOwn(parsed.flags, 'prototype')).toBe(true);
    expect(parsed.flags.constructor).toBe(true);
    expect(parsed.flags.prototype).toBe(false);
    expect(parsed.settings.constructor).toBe('safe');
    expect(parsed.settings.prototype).toBe(0);
    expect(countOwnKeys(parsed.flags)).toBe(2);
    expect(countOwnKeys(parsed.settings)).toBe(2);

    const serialized = JSON.parse(formatConfigJson(parsed));
    expect(serialized.flags.constructor).toBe(true);
    expect(serialized.flags.prototype).toBe(false);
    expect(serialized.settings.constructor).toBe('safe');
    expect(serialized.settings.prototype).toBe(0);
  });

  it('rejects invalid projectId and environment before calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(getConsumerConfigRequest('bad-id', 'staging')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
    await expect(getConsumerConfigRequest(PROJECT_ID, 'qa')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'null response', body: null },
    {
      label: 'success false',
      body: { success: false, data: { flags: {}, settings: {} } },
    },
    { label: 'missing settings', body: { success: true, data: { flags: {} } } },
    {
      label: 'unexpected internal metadata key',
      body: { success: true, data: { flags: {}, settings: {}, ownerId: '123' } },
    },
    {
      label: 'string boolean in flags',
      body: { success: true, data: { flags: { dark_mode: 'false' }, settings: {} } },
    },
    {
      label: 'array flags',
      body: { success: true, data: { flags: [], settings: {} } },
    },
    {
      label: 'invalid key name',
      body: { success: true, data: { flags: { 'Bad-Key': true }, settings: {} } },
    },
    {
      label: 'object value in settings',
      body: { success: true, data: { flags: {}, settings: { cfg: { nested: 1 } } } },
    },
    {
      label: 'bare empty data object without flags/settings',
      body: { success: true, data: {} },
    },
    {
      label: 'non-finite number in settings',
      body: { success: true, data: { flags: {}, settings: { max_retry: Infinity } } },
    },
  ])('rejects malformed config response: $label', ({ body }) => {
    expect(() => parseConsumerConfigResponse(body)).toThrow(ApiError);
    try {
      parseConsumerConfigResponse(body);
    } catch (error) {
      expect(error.code).toBe('INVALID_RESPONSE');
    }
  });

  it('normalizes genuine fetch TypeError into ApiError NETWORK_ERROR treated as outage', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    let caught;
    try {
      await getConsumerConfigRequest(PROJECT_ID, 'development');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught.code).toBe('NETWORK_ERROR');
    expect(caught.isNetworkError).toBe(true);
    expect(isOutageError(caught)).toBe(true);
  });
});

describe('resolveConsumerConfigState (pure fallback logic)', () => {
  const defaultSnapshot = createDefaultSnapshot();
  const cachedSnapshot = {
    config: {
      flags: createNullProtoMap([['dark_mode', true]]),
      settings: createNullProtoMap([['welcome_message', 'Cached Hi']]),
    },
    syncedAt: '2026-12-27T10:00:00.000Z',
  };

  it('returns loading when no cache and no error exist', () => {
    const state = resolveConsumerConfigState({
      cachedSnapshot: null,
      error: null,
      defaultSnapshot,
    });
    expect(state.source).toBe('loading');
    expect(state.isFallback).toBe(false);
    expect(state.lastSyncedAt).toBeNull();
    expect(state.config).toBe(defaultSnapshot);
  });

  it('returns live when cached snapshot exists and no error is active', () => {
    const state = resolveConsumerConfigState({
      cachedSnapshot,
      error: null,
      defaultSnapshot,
    });
    expect(state.source).toBe('live');
    expect(state.isFallback).toBe(false);
    expect(state.config).toBe(cachedSnapshot.config);
    expect(state.lastSyncedAt).toBe(cachedSnapshot.syncedAt);
  });

  it.each([
    ['network error', new ApiError('Network', { code: 'NETWORK_ERROR' })],
    ['timeout', new ApiError('Timeout', { code: 'TIMEOUT' })],
    [
      'server 500',
      new ApiError('Server', { status: 500, code: 'INTERNAL_SERVER_ERROR' }),
    ],
    ['malformed response', new ApiError('Bad', { code: 'INVALID_RESPONSE' })],
    ['simulated outage', new ApiError('Sim', { code: 'SIMULATED_OUTAGE' })],
  ])(
    'falls back to cached on %s when cache exists, otherwise defaults',
    (_label, error) => {
      expect(isOutageError(error)).toBe(true);

      const withCache = resolveConsumerConfigState({
        cachedSnapshot,
        error,
        defaultSnapshot,
      });
      expect(withCache.source).toBe('cached');
      expect(withCache.isFallback).toBe(true);
      expect(withCache.config).toBe(cachedSnapshot.config);
      expect(withCache.lastSyncedAt).toBe(cachedSnapshot.syncedAt);

      const withoutCache = resolveConsumerConfigState({
        cachedSnapshot: null,
        error,
        defaultSnapshot,
      });
      expect(withoutCache.source).toBe('defaults');
      expect(withoutCache.isFallback).toBe(true);
      expect(withoutCache.config).toBe(defaultSnapshot);
      expect(withoutCache.lastSyncedAt).toBeNull();
    },
  );

  it('does not treat 401, 403, 404, 400, or abort as outages', () => {
    const nonOutages = [
      new ApiError('Unauthorized', { status: 401, code: 'UNAUTHORIZED' }),
      new ApiError('Forbidden', { status: 403, code: 'FORBIDDEN' }),
      new ApiError('Not found', { status: 404, code: 'PROJECT_NOT_FOUND' }),
      new ApiError('Bad request', { status: 400, code: 'VALIDATION_ERROR' }),
      new ApiError('Aborted', { code: 'ABORTED' }),
    ];

    for (const error of nonOutages) {
      expect(isOutageError(error)).toBe(false);
      const state = resolveConsumerConfigState({
        cachedSnapshot,
        error,
        defaultSnapshot,
      });
      expect(state.source).toBe('error');
      expect(state.config).toBeNull();
      expect(state.isFallback).toBe(false);
    }
  });

  it('tracks config vs default origin and preserves falsy preview values', () => {
    const config = {
      flags: createNullProtoMap([
        ['dark_mode', false],
        ['upi_payments', false],
      ]),
      settings: createNullProtoMap([
        ['welcome_message', ''],
        ['payment_timeout', 0],
        ['max_retry_attempts', 0],
      ]),
    };

    const preview = resolveCheckoutPreviewValues(config, 'live');
    expect(preview.entries.dark_mode).toEqual({ value: false, origin: 'config' });
    expect(preview.entries.upi_payments).toEqual({ value: false, origin: 'config' });
    expect(preview.entries.welcome_message).toEqual({ value: '', origin: 'config' });
    expect(preview.entries.payment_timeout).toEqual({ value: 0, origin: 'config' });
    expect(preview.entries.max_retry_attempts).toEqual({ value: 0, origin: 'config' });
    expect(preview.entries.new_checkout).toEqual({ value: false, origin: 'default' });
    expect(preview.configuredCount).toBe(5);
    expect(preview.defaultCount).toBe(4);
  });

  it('safely handles null and missing flags/settings maps without throwing', () => {
    for (const config of [null, undefined, {}, { flags: null, settings: null }]) {
      const preview = resolveCheckoutPreviewValues(config, 'live');
      expect(preview.entries.dark_mode).toEqual({ value: false, origin: 'default' });
      expect(preview.entries.welcome_message).toEqual({
        value: 'Welcome',
        origin: 'default',
      });
      expect(preview.configuredCount).toBe(0);
      expect(preview.defaultCount).toBe(9);
    }
  });

  it('preserves valid empty snapshots while rejecting bare {} as cache', () => {
    const emptyValidSnapshot = {
      config: parseConsumerConfigResponse({
        success: true,
        data: { flags: {}, settings: {} },
      }),
      syncedAt: '2026-12-27T11:00:00.000Z',
    };

    const liveEmpty = resolveConsumerConfigState({
      cachedSnapshot: emptyValidSnapshot,
      error: null,
      defaultSnapshot,
    });
    expect(liveEmpty.source).toBe('live');
    expect(liveEmpty.isFallback).toBe(false);
    expect(liveEmpty.lastSyncedAt).toBe(emptyValidSnapshot.syncedAt);

    const cachedEmpty = resolveConsumerConfigState({
      cachedSnapshot: emptyValidSnapshot,
      error: new ApiError('Network', { code: 'NETWORK_ERROR' }),
      defaultSnapshot,
    });
    expect(cachedEmpty.source).toBe('cached');
    expect(cachedEmpty.isFallback).toBe(true);
    expect(cachedEmpty.lastSyncedAt).toBe(emptyValidSnapshot.syncedAt);

    const bareObjectCache = resolveConsumerConfigState({
      cachedSnapshot: { config: {}, syncedAt: '2026-12-27T11:00:00.000Z' },
      error: new ApiError('Network', { code: 'NETWORK_ERROR' }),
      defaultSnapshot,
    });
    expect(bareObjectCache.source).toBe('defaults');
    expect(bareObjectCache.lastSyncedAt).toBeNull();
  });

  it('does not classify generic Error or unrelated TypeError as outages', () => {
    const programmingErrors = [
      new Error('Unexpected state'),
      new TypeError("Cannot read properties of undefined (reading 'flags')"),
    ];

    for (const error of programmingErrors) {
      expect(isOutageError(error)).toBe(false);
      const state = resolveConsumerConfigState({
        cachedSnapshot,
        error,
        defaultSnapshot,
      });
      expect(state.source).toBe('error');
      expect(state.config).toBeNull();
      expect(state.isFallback).toBe(false);
    }
  });

  it('never allows simulated outage, INVALID_RESPONSE, or cache to override 400/401/403/404', () => {
    const clientAuthErrors = [
      new ApiError('Bad request', { status: 400, code: 'VALIDATION_ERROR' }),
      new ApiError('Unauthorized', { status: 401, code: 'UNAUTHORIZED' }),
      new ApiError('Forbidden', { status: 403, code: 'FORBIDDEN' }),
      new ApiError('Not found', { status: 404, code: 'PROJECT_NOT_FOUND' }),
      new ApiError('Unreadable 403', { status: 403, code: 'INVALID_RESPONSE' }),
      new ApiError('Unreadable 401', { status: 401, code: 'INVALID_RESPONSE' }),
    ];

    for (const error of clientAuthErrors) {
      expect(isClientOrAuthError(error)).toBe(true);
      expect(isOutageError(error)).toBe(false);

      const state = resolveConsumerConfigState({
        cachedSnapshot,
        error,
        defaultSnapshot,
        isSimulatedOutage: true,
      });
      expect(state.source).toBe('error');
      expect(state.config).toBeNull();
      expect(state.lastSyncedAt).toBeNull();
      expect(state.isFallback).toBe(false);
      expect(state.error).toBe(error);
    }
  });

  it('recovers to live once error clears and a valid snapshot exists', () => {
    const outageState = resolveConsumerConfigState({
      cachedSnapshot,
      error: new ApiError('Server down', { status: 500, code: 'INTERNAL_SERVER_ERROR' }),
      defaultSnapshot,
    });
    expect(outageState.source).toBe('cached');

    const recovered = resolveConsumerConfigState({
      cachedSnapshot,
      error: null,
      defaultSnapshot,
      isSimulatedOutage: false,
    });
    expect(recovered.source).toBe('live');
    expect(recovered.isFallback).toBe(false);
    expect(recovered.error).toBeNull();
    expect(recovered.config).toBe(cachedSnapshot.config);
  });
});

describe('stale 401 protection for playground', () => {
  it('ignores delayed 401 from previous user and clears on active user 401', () => {
    const queryClient = new QueryClient();
    const userB = { id: 'user-b', name: 'Grace', email: 'grace@example.com' };
    queryClient.setQueryData(authKeys.me(), userB);
    const keyB = playgroundKeys.snapshot('user-b', PROJECT_ID, 'development');
    queryClient.setQueryData(keyB, { config: createDefaultSnapshot(), syncedAt: 'now' });

    const error401 = new ApiError('Unauthorized', { status: 401, code: 'UNAUTHORIZED' });

    handlePlaygroundUnauthorized(error401, queryClient, 'user-a');
    expect(queryClient.getQueryData(authKeys.me())).toEqual(userB);
    expect(queryClient.getQueryData(keyB)).toBeDefined();

    handlePlaygroundUnauthorized(error401, queryClient, 'user-b');
    expect(queryClient.getQueryData(authKeys.me())).toBeNull();
    expect(queryClient.getQueryData(keyB)).toBeUndefined();
  });
});
