import { ApiError } from '../../lib/apiClient.js';
import { getProjectDashboardRequest } from './dashboardApi.js';
import {
  formatActorName,
  formatRelativeTime,
  formatSettingValue,
  getChangeSummaryItems,
  resolveEnvironmentParam,
} from './dashboardUtils.js';

const PROJECT_ID = '607f1f77bcf86cd7994390aa';

function makeDashboardData(overrides = {}) {
  return {
    environment: 'staging',
    projectCount: 3,
    counts: {
      featureFlags: { total: 4, enabled: 2, disabled: 2 },
      configurations: { total: 3 },
    },
    recentChanges: [
      {
        id: '807f1f77bcf86cd799439001',
        projectId: PROJECT_ID,
        actor: {
          id: '507f1f77bcf86cd799439011',
          name: 'Ada Lovelace',
          email: 'ada@example.com',
        },
        key: 'max_retries',
        action: 'updated',
        environments: ['staging'],
        before: {
          key: 'max_retries',
          kind: 'configuration',
          type: 'number',
          description: '',
          values: { development: 0, staging: 0, production: 1 },
        },
        after: {
          key: 'max_retries',
          kind: 'configuration',
          type: 'number',
          description: '',
          values: { development: 0, staging: 3, production: 1 },
        },
        createdAt: '2026-12-25T12:05:00.000Z',
      },
    ],
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('dashboardApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests dashboard with environment query param and credentials included', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: makeDashboardData({ environment: 'staging' }),
      }),
    );

    const result = await getProjectDashboardRequest(PROJECT_ID, 'staging');
    expect(result.environment).toBe('staging');
    expect(result.recentChanges[0].before.values.staging).toBe(0);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(
      `/projects/${PROJECT_ID}/dashboard?environment=staging`,
    );
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
  });

  it('rejects invalid projectId or environment before calling fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(getProjectDashboardRequest('bad-id', 'staging')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });
    await expect(getProjectDashboardRequest(PROJECT_ID, 'qa')).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 400,
    });

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'null body', body: null },
    { label: 'missing data', body: { success: true } },
    { label: 'success false', body: { success: false, data: makeDashboardData() } },
    {
      label: 'mismatched environment',
      body: { success: true, data: makeDashboardData({ environment: 'production' }) },
    },
    {
      label: 'inconsistent flag sum',
      body: {
        success: true,
        data: makeDashboardData({
          counts: {
            featureFlags: { total: 5, enabled: 2, disabled: 2 },
            configurations: { total: 1 },
          },
        }),
      },
    },
    {
      label: 'negative projectCount',
      body: { success: true, data: makeDashboardData({ projectCount: -1 }) },
    },
    {
      label: 'invalid event timestamp',
      body: {
        success: true,
        data: makeDashboardData({
          recentChanges: [
            {
              ...makeDashboardData().recentChanges[0],
              createdAt: 'not-a-timestamp',
            },
          ],
        }),
      },
    },
  ])('rejects malformed dashboard response: $label', async ({ body }) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 200));

    try {
      await getProjectDashboardRequest(PROJECT_ID, 'staging');
      expect.fail('Expected ApiError to be thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.code).toBe('INVALID_RESPONSE');
    }
  });
});

describe('dashboardUtils', () => {
  it('resolves valid and invalid environment query params safely', () => {
    expect(resolveEnvironmentParam('staging')).toBe('staging');
    expect(resolveEnvironmentParam('production')).toBe('production');
    expect(resolveEnvironmentParam('development')).toBe('development');
    expect(resolveEnvironmentParam('unknown')).toBe('development');
    expect(resolveEnvironmentParam(null)).toBe('development');
  });

  it('handles missing actor fallbacks and falsy setting values', () => {
    expect(formatActorName(null)).toBe('Deleted user');
    expect(formatActorName({ id: 'u1' })).toBe('Unknown user');
    expect(formatActorName({ id: 'u1', email: 'a@b.com' })).toBe('a@b.com');
    expect(formatActorName({ id: 'u1', name: 'Ada' })).toBe('Ada');

    expect(formatSettingValue(false)).toBe('false');
    expect(formatSettingValue(0)).toBe('0');
    expect(formatSettingValue('')).toBe('""');
    expect(formatSettingValue('Hello')).toBe('"Hello"');
  });

  it('formats relative timestamps deterministically', () => {
    const now = Date.parse('2026-12-26T12:00:00.000Z');
    expect(formatRelativeTime('2026-12-26T11:59:45.000Z', now)).toBe('Just now');
    expect(formatRelativeTime('2026-12-26T11:55:00.000Z', now)).toBe('5m ago');
    expect(formatRelativeTime('2026-12-26T09:00:00.000Z', now)).toBe('3h ago');
    expect(formatRelativeTime('2026-12-24T12:00:00.000Z', now)).toBe('2d ago');
  });

  it('summarizes description-only updates and deleted settings preserving falsy values', () => {
    const descriptionUpdate = getChangeSummaryItems({
      action: 'updated',
      environments: [],
      before: {
        key: 'welcome_message',
        kind: 'configuration',
        type: 'string',
        description: '',
        values: { development: '', staging: '', production: '' },
      },
      after: {
        key: 'welcome_message',
        kind: 'configuration',
        type: 'string',
        description: 'Banner copy',
        values: { development: '', staging: '', production: '' },
      },
    });
    expect(descriptionUpdate).toEqual([
      { label: 'description', before: '(empty)', after: '"Banner copy"' },
    ]);

    const deletedSetting = getChangeSummaryItems({
      action: 'deleted',
      environments: ['development', 'staging', 'production'],
      before: {
        key: 'max_items',
        kind: 'configuration',
        type: 'number',
        description: '',
        values: { development: 0, staging: 5, production: 10 },
      },
      after: null,
    });
    expect(deletedSetting).toEqual([
      { label: 'dev', before: '0', after: null },
      { label: 'staging', before: '5', after: null },
      { label: 'prod', before: '10', after: null },
    ]);
  });
});
