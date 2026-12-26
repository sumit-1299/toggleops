import { ApiError } from '../../lib/apiClient.js';
import {
  buildSettingsQuery,
  createConfigurationRequest,
  createFeatureFlagRequest,
  deleteSettingRequest,
  getSettingByKeyRequest,
  listSettingsRequest,
  updateFlagValueRequest,
  updateSettingDescriptionRequest,
  updateSettingValueRequest,
} from './settingApi.js';
import { parseFiniteNumberInput } from './settingSchemas.js';
import { resolveSearchParam, resolveStateFilterParam } from './settingUtils.js';

const PROJECT_ID = '607f1f77bcf86cd7994390aa';

const FLAG = {
  id: '707f1f77bcf86cd7994390cc',
  projectId: PROJECT_ID,
  key: 'dark_mode',
  kind: 'feature_flag',
  type: 'boolean',
  description: 'Enable dark theme',
  values: { development: false, staging: true, production: false },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_NUMBER = {
  id: '707f1f77bcf86cd7994390dd',
  projectId: PROJECT_ID,
  key: 'max_retries',
  kind: 'configuration',
  type: 'number',
  description: '',
  values: { development: 0, staging: 2, production: 5 },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_STRING = {
  id: '707f1f77bcf86cd7994390ee',
  projectId: PROJECT_ID,
  key: 'welcome_message',
  kind: 'configuration',
  type: 'string',
  description: 'Banner text',
  values: { development: '', staging: 'Hi', production: 'Welcome' },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('settingApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds valid backend query parameters and omits empty/default filters', () => {
    expect(
      buildSettingsQuery({ kind: 'feature_flag', search: '   ', state: 'all' }),
    ).toEqual({ kind: 'feature_flag' });
    expect(
      buildSettingsQuery({
        kind: 'feature_flag',
        search: '  dark ',
        environment: 'staging',
        state: 'enabled',
      }),
    ).toEqual({
      kind: 'feature_flag',
      search: 'dark',
      environment: 'staging',
      state: 'enabled',
    });

    expect(() =>
      buildSettingsQuery({
        kind: 'configuration',
        environment: 'staging',
        state: 'enabled',
      }),
    ).toThrow(ApiError);
    expect(() => buildSettingsQuery({ kind: 'feature_flag', state: 'enabled' })).toThrow(
      ApiError,
    );
    expect(() => buildSettingsQuery({ search: 'a'.repeat(65) })).toThrow(ApiError);
  });

  it('lists settings preserving false, 0, and empty string values', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: { settings: [FLAG, CONFIG_NUMBER, CONFIG_STRING] },
      }),
    );

    const results = await listSettingsRequest(PROJECT_ID, { kind: 'configuration' });
    expect(results[0].values.development).toBe(false);
    expect(results[1].values.development).toBe(0);
    expect(results[2].values.development).toBe('');

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(`/projects/${PROJECT_ID}/settings?kind=configuration`);
    expect(init.credentials).toBe('include');
  });

  it('fetches a single setting by key and rejects invalid keys before calling fetch', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { setting: FLAG } }));

    await expect(getSettingByKeyRequest(PROJECT_ID, 'dark_mode')).resolves.toEqual(FLAG);

    await expect(getSettingByKeyRequest(PROJECT_ID, 'Invalid-Key')).rejects.toMatchObject(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
      },
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it.each([
    { label: 'null body', body: null },
    { label: 'missing settings array', body: { success: true, data: {} } },
    { label: 'success false', body: { success: false, data: { settings: [FLAG] } } },
    {
      label: 'flag with non-boolean type',
      body: { success: true, data: { settings: [{ ...FLAG, type: 'string' }] } },
    },
    {
      label: 'string false for boolean setting',
      body: {
        success: true,
        data: {
          settings: [
            {
              ...FLAG,
              values: { development: 'false', staging: true, production: false },
            },
          ],
        },
      },
    },
    {
      label: 'type mismatch for number setting',
      body: {
        success: true,
        data: {
          settings: [
            {
              ...CONFIG_NUMBER,
              values: { development: '0', staging: 2, production: 5 },
            },
          ],
        },
      },
    },
  ])('rejects malformed settings response: $label', async ({ body }) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 200));

    await expect(listSettingsRequest(PROJECT_ID)).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID_RESPONSE',
    });
  });

  it('validates createFeatureFlagRequest and sends exact payload', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { setting: FLAG } }, 201),
      );

    await expect(
      createFeatureFlagRequest(PROJECT_ID, {
        key: 'Bad-Key',
        description: '',
        confirmProduction: true,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await expect(
      createFeatureFlagRequest(PROJECT_ID, {
        key: 'dark_mode',
        description: '',
        confirmProduction: false,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await createFeatureFlagRequest(PROJECT_ID, {
      key: 'dark_mode',
      description: '  Enable dark theme  ',
      confirmProduction: true,
    });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(`/projects/${PROJECT_ID}/settings`);
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(JSON.parse(init.body)).toEqual({
      key: 'dark_mode',
      kind: 'feature_flag',
      description: 'Enable dark theme',
      confirmProduction: true,
    });
  });

  it('enforces boolean values and production confirmation in updateFlagValueRequest', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { setting: FLAG } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { setting: FLAG } }));

    await expect(
      updateFlagValueRequest(PROJECT_ID, 'dark_mode', {
        environment: 'staging',
        value: 'true',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await expect(
      updateFlagValueRequest(PROJECT_ID, 'dark_mode', {
        environment: 'production',
        value: true,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await updateFlagValueRequest(PROJECT_ID, 'dark_mode', {
      environment: 'staging',
      value: true,
    });
    await updateFlagValueRequest(PROJECT_ID, 'dark_mode', {
      environment: 'production',
      value: true,
      confirmProduction: true,
    });

    const [, stagingInit] = fetchSpy.mock.calls[0];
    expect(stagingInit.method).toBe('PATCH');
    expect(JSON.parse(stagingInit.body)).toEqual({ environment: 'staging', value: true });

    const [, prodInit] = fetchSpy.mock.calls[1];
    expect(JSON.parse(prodInit.body)).toEqual({
      environment: 'production',
      value: true,
      confirmProduction: true,
    });
  });

  it('validates finite number input strictly without converting empty strings to 0', () => {
    expect(parseFiniteNumberInput('')).toMatchObject({ valid: false });
    expect(parseFiniteNumberInput('   ')).toMatchObject({ valid: false });
    expect(parseFiniteNumberInput('abc')).toMatchObject({ valid: false });
    expect(parseFiniteNumberInput('Infinity')).toMatchObject({ valid: false });
    expect(parseFiniteNumberInput('1e999')).toMatchObject({ valid: false });

    expect(parseFiniteNumberInput('0')).toEqual({ valid: true, value: 0 });
    expect(parseFiniteNumberInput('-0')).toEqual({ valid: true, value: 0 });
    expect(parseFiniteNumberInput('-12.5')).toEqual({ valid: true, value: -12.5 });
    expect(parseFiniteNumberInput('3.14')).toEqual({ valid: true, value: 3.14 });
  });

  it('validates createConfigurationRequest and updateSettingValueRequest JSON types', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { setting: CONFIG_NUMBER } }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { setting: CONFIG_STRING } }, 200),
      );

    await expect(
      createConfigurationRequest(PROJECT_ID, {
        key: 'max_retries',
        type: 'number',
        values: { development: '0', staging: 2, production: 5 },
        confirmProduction: true,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await expect(
      createConfigurationRequest(PROJECT_ID, {
        key: 'max_retries',
        type: 'number',
        values: { development: 0, staging: 2, production: 5 },
        confirmProduction: false,
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await createConfigurationRequest(PROJECT_ID, {
      key: 'max_retries',
      type: 'number',
      description: '  Retry limit  ',
      values: { development: 0, staging: -2.5, production: 5 },
      confirmProduction: true,
    });

    await updateSettingValueRequest(PROJECT_ID, 'welcome_message', {
      environment: 'development',
      type: 'string',
      value: '  padded  ',
    });

    const [, createInit] = fetchSpy.mock.calls[0];
    expect(JSON.parse(createInit.body)).toEqual({
      key: 'max_retries',
      kind: 'configuration',
      type: 'number',
      description: 'Retry limit',
      values: { development: 0, staging: -2.5, production: 5 },
      confirmProduction: true,
    });

    const [, patchInit] = fetchSpy.mock.calls[1];
    expect(JSON.parse(patchInit.body)).toEqual({
      environment: 'development',
      value: '  padded  ',
    });
  });

  it('validates description update and delete requests including DELETE JSON body', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { setting: FLAG } }))
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          data: { message: 'Setting deleted successfully' },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }));

    await expect(
      updateSettingDescriptionRequest(PROJECT_ID, 'dark_mode', 'a'.repeat(501)),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await expect(
      deleteSettingRequest(PROJECT_ID, 'dark_mode', { confirmProduction: false }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });

    await updateSettingDescriptionRequest(PROJECT_ID, 'dark_mode', '  Updated note  ');
    await deleteSettingRequest(PROJECT_ID, 'dark_mode', { confirmProduction: true });

    const [descUrl, descInit] = fetchSpy.mock.calls[0];
    expect(String(descUrl)).toContain(
      `/projects/${PROJECT_ID}/settings/dark_mode/description`,
    );
    expect(descInit.method).toBe('PATCH');
    expect(JSON.parse(descInit.body)).toEqual({ description: 'Updated note' });

    const [delUrl, delInit] = fetchSpy.mock.calls[1];
    expect(String(delUrl)).toContain(`/projects/${PROJECT_ID}/settings/dark_mode`);
    expect(delInit.method).toBe('DELETE');
    expect(delInit.credentials).toBe('include');
    expect(JSON.parse(delInit.body)).toEqual({ confirmProduction: true });

    await expect(
      deleteSettingRequest(PROJECT_ID, 'dark_mode', { confirmProduction: true }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

describe('settingUtils', () => {
  it('resolves valid state and search params cleanly', () => {
    expect(resolveStateFilterParam('enabled')).toBe('enabled');
    expect(resolveStateFilterParam('disabled')).toBe('disabled');
    expect(resolveStateFilterParam('bogus')).toBe('all');
    expect(resolveSearchParam('  dark  ')).toBe('dark');
    expect(resolveSearchParam('x'.repeat(80))).toHaveLength(64);
  });
});
