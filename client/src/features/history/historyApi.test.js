import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../lib/apiClient.js';
import { authKeys } from '../auth/authKeys.js';
import { handleSettingUnauthorized } from '../settings/useSettings.js';
import { getProjectHistoryRequest } from './historyApi.js';
import {
  getEventKindAndType,
  getUpdatedFieldChanges,
  resolveLimitParam,
  resolvePageParam,
} from './historyUtils.js';
import { handleHistoryUnauthorized } from './useHistory.js';

const PROJECT_ID = '607f1f77bcf86cd7994390aa';

function makeEvent(overrides = {}) {
  return {
    id: '807f1f77bcf86cd799439001',
    projectId: PROJECT_ID,
    actor: {
      id: '507f1f77bcf86cd799439011',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    },
    key: 'welcome_message',
    action: 'updated',
    environments: ['development'],
    before: {
      key: 'welcome_message',
      kind: 'configuration',
      type: 'string',
      description: 'Old note',
      values: { development: '', staging: 'Hi', production: 'Welcome' },
    },
    after: {
      key: 'welcome_message',
      kind: 'configuration',
      type: 'string',
      description: 'New note',
      values: { development: '  padded  ', staging: 'Hi', production: 'Welcome' },
    },
    createdAt: '2026-12-26T05:00:00.000Z',
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('historyApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests paginated history with credentials included and validates response', async () => {
    const payload = {
      events: [makeEvent()],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: payload }));

    const result = await getProjectHistoryRequest(PROJECT_ID, { page: 1, limit: 20 });
    expect(result).toEqual(payload);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(`/projects/${PROJECT_ID}/history?page=1&limit=20`);
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
  });

  it('rejects invalid projectId, page, limit, and offset overflow before calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(
      getProjectHistoryRequest('invalid', { page: 1, limit: 20 }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    await expect(
      getProjectHistoryRequest(PROJECT_ID, { page: 0, limit: 20 }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    await expect(
      getProjectHistoryRequest(PROJECT_ID, { page: 1, limit: 101 }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    await expect(
      getProjectHistoryRequest(PROJECT_ID, {
        page: Number.MAX_SAFE_INTEGER,
        limit: 20,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'null body', body: null },
    { label: 'missing events', body: { success: true, data: { pagination: {} } } },
    { label: 'success false', body: { success: false, data: { events: [] } } },
    {
      label: 'mismatched totalPages',
      body: {
        success: true,
        data: {
          events: [],
          pagination: { total: 25, page: 1, limit: 10, totalPages: 2 },
        },
      },
    },
    {
      label: 'invalid event timestamp',
      body: {
        success: true,
        data: {
          events: [makeEvent({ createdAt: 'not-a-date' })],
          pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
        },
      },
    },
    {
      label: 'zero total with non-zero totalPages',
      body: {
        success: true,
        data: {
          events: [],
          pagination: { total: 0, page: 1, limit: 20, totalPages: 1 },
        },
      },
    },
  ])('rejects malformed history response: $label', async ({ body }) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 200));

    await expect(
      getProjectHistoryRequest(PROJECT_ID, { page: 1, limit: 20 }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID_RESPONSE',
    });
  });

  it('accepts zero total when totalPages is 0', async () => {
    const payload = {
      events: [],
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ success: true, data: payload }),
    );

    await expect(
      getProjectHistoryRequest(PROJECT_ID, { page: 1, limit: 20 }),
    ).resolves.toEqual(payload);
  });
});

describe('historyUtils', () => {
  it('resolves valid and invalid pagination URL params safely', () => {
    expect(resolvePageParam('3')).toBe(3);
    expect(resolvePageParam('0')).toBe(1);
    expect(resolvePageParam('-2')).toBe(1);
    expect(resolvePageParam('abc')).toBe(1);
    expect(resolvePageParam('999999999999999', 20)).toBe(1);

    expect(resolveLimitParam('10')).toBe(10);
    expect(resolveLimitParam('20')).toBe(20);
    expect(resolveLimitParam('50')).toBe(50);
    expect(resolveLimitParam('25')).toBe(20);
    expect(resolveLimitParam('100')).toBe(20);
  });

  it('extracts kind/type and computes only changed fields preserving falsy/whitespace values', () => {
    const event = makeEvent();
    expect(getEventKindAndType(event)).toEqual({
      kind: 'configuration',
      type: 'string',
    });

    expect(getUpdatedFieldChanges(event)).toEqual([
      {
        field: 'description',
        label: 'Description',
        before: 'Old note',
        after: 'New note',
        isDescription: true,
      },
      {
        field: 'development',
        label: 'development',
        before: '',
        after: '  padded  ',
        type: 'string',
        kind: 'configuration',
        isDescription: false,
      },
    ]);
  });
});

describe('stale 401 unauthorized protection', () => {
  it('ignores delayed 401 from previous user after another user signs in', () => {
    const queryClient = new QueryClient();
    const userB = { id: 'user-b', name: 'Grace', email: 'grace@example.com' };
    queryClient.setQueryData(authKeys.me(), userB);
    queryClient.setQueryData(['projects', 'user-b', 'list'], [{ id: 'p2' }]);

    const unauthorizedError = new ApiError('Unauthorized', {
      status: 401,
      code: 'UNAUTHORIZED',
    });

    handleSettingUnauthorized(unauthorizedError, queryClient, 'user-a');
    handleHistoryUnauthorized(unauthorizedError, queryClient, 'user-a');

    expect(queryClient.getQueryData(authKeys.me())).toEqual(userB);
    expect(queryClient.getQueryData(['projects', 'user-b', 'list'])).toEqual([
      { id: 'p2' },
    ]);
  });

  it('clears session when 401 matches the currently authenticated user', () => {
    const queryClient = new QueryClient();
    const userA = { id: 'user-a', name: 'Ada', email: 'ada@example.com' };
    queryClient.setQueryData(authKeys.me(), userA);
    queryClient.setQueryData(['projects', 'user-a', 'list'], [{ id: 'p1' }]);

    const unauthorizedError = new ApiError('Unauthorized', {
      status: 401,
      code: 'UNAUTHORIZED',
    });

    handleSettingUnauthorized(unauthorizedError, queryClient, 'user-a');

    expect(queryClient.getQueryData(authKeys.me())).toBeNull();
    expect(queryClient.getQueryData(['projects', 'user-a', 'list'])).toBeUndefined();
  });
});
