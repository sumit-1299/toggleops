import mongoose from 'mongoose';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import Project from '../src/models/Project.js';
import Setting from '../src/models/Setting.js';
import AuditLog from '../src/models/AuditLog.js';
import {
  createConfigurationSetting,
  createFeatureFlag,
  deleteSetting,
  getProjectSetting,
  listProjectSettings,
  updateSettingDescription,
  updateSettingValue,
} from '../src/services/setting.service.js';

const ACTOR_A = '507f1f77bcf86cd799439011';
const ACTOR_B = '507f1f77bcf86cd799439022';
const PROJECT_A = '607f1f77bcf86cd7994390aa';
const PROJECT_B = '607f1f77bcf86cd7994390bb';
const SETTING_ID = '707f1f77bcf86cd7994390cc';
const NOW = new Date('2026-12-25T12:00:00.000Z');
const LATER = new Date('2026-12-25T12:05:00.000Z');

function createMockSession() {
  return {
    withTransaction: vi.fn(async (callback) => callback()),
    endSession: vi.fn().mockResolvedValue(undefined),
  };
}

function mockQueryChain(result) {
  const chain = {
    select: vi.fn(),
    sort: vi.fn(),
    session: vi.fn(),
    lean: vi.fn().mockResolvedValue(result),
  };
  chain.select.mockReturnValue(chain);
  chain.sort.mockReturnValue(chain);
  chain.session.mockReturnValue(chain);
  return chain;
}

describe('Setting & AuditLog Models and Service Layer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Mongoose Schemas and Indexes', () => {
    it('should define Setting schema on settings collection with unique (projectId, key) index and immutable fields', () => {
      const schema = Setting.schema;

      expect(schema.options.collection).toBe('settings');
      expect(schema.path('projectId').options.ref).toBe('Project');
      expect(schema.path('projectId').options.immutable).toBe(true);
      expect(schema.path('key').options.immutable).toBe(true);
      expect(schema.path('kind').options.immutable).toBe(true);
      expect(schema.path('type').options.immutable).toBe(true);
      expect(schema.path('createdAt')).toBeDefined();
      expect(schema.path('updatedAt')).toBeDefined();

      expect(schema.indexes()).toContainEqual([
        { projectId: 1, key: 1 },
        { unique: true },
      ]);
    });

    it('should enforce strict JSON types on Setting schema without coercion and preserve false, 0 and empty string', async () => {
      const validFlag = new Setting({
        projectId: PROJECT_A,
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        values: { development: false, staging: true, production: false },
      });
      await expect(validFlag.validate()).resolves.toBeUndefined();

      const validZero = new Setting({
        projectId: PROJECT_A,
        key: 'retry_count',
        kind: 'configuration',
        type: 'number',
        values: { development: 0, staging: 3, production: 5 },
      });
      await expect(validZero.validate()).resolves.toBeUndefined();

      const validEmptyString = new Setting({
        projectId: PROJECT_A,
        key: 'welcome_message',
        kind: 'configuration',
        type: 'string',
        values: { development: '', staging: 'Hi', production: 'Welcome' },
      });
      await expect(validEmptyString.validate()).resolves.toBeUndefined();

      // Reject string "false" for boolean (no Mongoose casting!)
      const coercedBool = new Setting({
        projectId: PROJECT_A,
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        values: { development: 'false', staging: false, production: false },
      });
      await expect(coercedBool.validate()).rejects.toThrow(/valid boolean/);

      // Reject numeric string and non-finite number
      const coercedNum = new Setting({
        projectId: PROJECT_A,
        key: 'timeout_ms',
        kind: 'configuration',
        type: 'number',
        values: { development: '100', staging: 100, production: 100 },
      });
      await expect(coercedNum.validate()).rejects.toThrow(/valid number/);

      const infNum = new Setting({
        projectId: PROJECT_A,
        key: 'timeout_ms',
        kind: 'configuration',
        type: 'number',
        values: { development: Number.POSITIVE_INFINITY, staging: 100, production: 100 },
      });
      await expect(infNum.validate()).rejects.toThrow(/valid number/);

      // Reject non-boolean feature flag type
      const stringFlag = new Setting({
        projectId: PROJECT_A,
        key: 'bad_flag',
        kind: 'feature_flag',
        type: 'string',
        values: { development: 'a', staging: 'b', production: 'c' },
      });
      await expect(stringFlag.validate()).rejects.toThrow(/boolean type/);
    });

    it('should define AuditLog schema on auditlogs collection with (projectId, createdAt desc) index and no updatedAt', () => {
      const schema = AuditLog.schema;

      expect(schema.options.collection).toBe('auditlogs');
      expect(schema.path('projectId').options.ref).toBe('Project');
      expect(schema.path('actorId').options.ref).toBe('User');
      expect(schema.path('key')).toBeDefined();
      expect(schema.path('action').options.enum).toEqual([
        'created',
        'updated',
        'deleted',
      ]);
      expect(schema.path('environments')).toBeDefined();
      expect(schema.path('before')).toBeDefined();
      expect(schema.path('after')).toBeDefined();
      expect(schema.path('createdAt')).toBeDefined();
      expect(schema.path('updatedAt')).toBeUndefined();

      expect(schema.indexes()).toContainEqual([{ projectId: 1, createdAt: -1 }, {}]);
    });
  });

  describe('Creation and Validation', () => {
    it('should create a feature flag defaulting to false in all environments and record audit snapshot in a transaction', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);

      const projectChain = mockQueryChain({ _id: PROJECT_A });
      const projectFindSpy = vi.spyOn(Project, 'findOne').mockReturnValue(projectChain);
      const existingChain = mockQueryChain(null);
      vi.spyOn(Setting, 'findOne').mockReturnValue(existingChain);

      const settingCreateSpy = vi
        .spyOn(Setting, 'create')
        .mockImplementation(async ([data]) => [
          { _id: SETTING_ID, ...data, createdAt: NOW, updatedAt: NOW },
        ]);
      const auditCreateSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await createFeatureFlag(ACTOR_A, PROJECT_A, {
        key: 'dark_mode',
        description: '  Toggle dark theme  ',
        confirmProduction: true,
      });

      expect(result).toEqual({
        id: SETTING_ID,
        projectId: PROJECT_A,
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        description: 'Toggle dark theme',
        values: { development: false, staging: false, production: false },
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
      });

      expect(projectFindSpy).toHaveBeenCalledWith({ _id: PROJECT_A, ownerId: ACTOR_A });
      expect(projectChain.session).toHaveBeenCalledWith(session);
      expect(existingChain.session).toHaveBeenCalledWith(session);
      expect(settingCreateSpy).toHaveBeenCalledWith(
        [
          {
            projectId: PROJECT_A,
            key: 'dark_mode',
            kind: 'feature_flag',
            type: 'boolean',
            description: 'Toggle dark theme',
            values: { development: false, staging: false, production: false },
          },
        ],
        { session },
      );
      expect(auditCreateSpy).toHaveBeenCalledWith(
        [
          {
            projectId: PROJECT_A,
            actorId: ACTOR_A,
            key: 'dark_mode',
            action: 'created',
            environments: ['development', 'staging', 'production'],
            before: null,
            after: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Toggle dark theme',
              values: { development: false, staging: false, production: false },
            },
          },
        ],
        { session },
      );
      expect(session.withTransaction).toHaveBeenCalledTimes(1);
      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(settingCreateSpy.mock.calls[0][0][0]).not.toHaveProperty(
        'confirmProduction',
      );
      expect(auditCreateSpy.mock.calls[0][0][0]).not.toHaveProperty('confirmProduction');
      expect(auditCreateSpy.mock.calls[0][0][0].after).not.toHaveProperty(
        'confirmProduction',
      );
    });

    it.each([
      ['missing confirmProduction', {}],
      ['false confirmProduction', { confirmProduction: false }],
      ['string "true" confirmProduction', { confirmProduction: 'true' }],
      ['numeric 1 confirmProduction', { confirmProduction: 1 }],
    ])(
      'should reject feature flag creation with %s',
      async (_label, confirmationOverride) => {
        const sessionSpy = vi.spyOn(mongoose, 'startSession');

        await expect(
          createFeatureFlag(ACTOR_A, PROJECT_A, {
            key: 'dark_mode',
            ...confirmationOverride,
          }),
        ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

        expect(sessionSpy).not.toHaveBeenCalled();
      },
    );

    it('should reject overriding initial feature flag values on creation', async () => {
      const sessionSpy = vi.spyOn(mongoose, 'startSession');

      await expect(
        createFeatureFlag(ACTOR_A, PROJECT_A, {
          key: 'dark_mode',
          values: { development: true, staging: true, production: true },
          confirmProduction: true,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      expect(sessionSpy).not.toHaveBeenCalled();
    });

    it('should create typed configuration settings when confirmProduction is literal true and preserve false, 0 and empty string', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(null));
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const settingCreateSpy = vi
        .spyOn(Setting, 'create')
        .mockImplementation(async ([data]) => [
          { _id: SETTING_ID, ...data, createdAt: NOW, updatedAt: NOW },
        ]);

      const strResult = await createConfigurationSetting(ACTOR_A, PROJECT_A, {
        key: 'welcome_message',
        type: 'string',
        values: { development: '', staging: 'Hi', production: 'Welcome' },
        confirmProduction: true,
      });
      expect(strResult.values.development).toBe('');

      const numResult = await createConfigurationSetting(ACTOR_A, PROJECT_A, {
        key: 'max_retries',
        type: 'number',
        values: { development: 0, staging: 2, production: 3 },
        confirmProduction: true,
      });
      expect(numResult.values.development).toBe(0);

      const boolResult = await createConfigurationSetting(ACTOR_A, PROJECT_A, {
        key: 'maintenance_enabled',
        type: 'boolean',
        values: { development: false, staging: false, production: false },
        confirmProduction: true,
      });
      expect(boolResult.values.production).toBe(false);

      // Ensure confirmProduction is never persisted as setting data
      for (const call of settingCreateSpy.mock.calls) {
        expect(call[0][0]).not.toHaveProperty('confirmProduction');
      }
    });

    it.each([
      ['missing confirmProduction', { confirmProduction: undefined }],
      ['false confirmProduction', { confirmProduction: false }],
      ['string "true" confirmProduction', { confirmProduction: 'true' }],
      ['numeric 1 confirmProduction', { confirmProduction: 1 }],
    ])(
      'should reject configuration creation with %s',
      async (_label, confirmationOverride) => {
        const sessionSpy = vi.spyOn(mongoose, 'startSession');

        await expect(
          createConfigurationSetting(ACTOR_A, PROJECT_A, {
            key: 'welcome_message',
            type: 'string',
            values: { development: 'a', staging: 'b', production: 'c' },
            ...confirmationOverride,
          }),
        ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

        expect(sessionSpy).not.toHaveBeenCalled();
      },
    );

    it.each([
      [
        'string "false" for boolean',
        {
          key: 'flag_a',
          type: 'boolean',
          values: { development: 'false', staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'numeric string for number',
        {
          key: 'num_a',
          type: 'number',
          values: { development: '10', staging: 10, production: 10 },
          confirmProduction: true,
        },
      ],
      [
        'Infinity for number',
        {
          key: 'num_b',
          type: 'number',
          values: { development: Number.POSITIVE_INFINITY, staging: 1, production: 1 },
          confirmProduction: true,
        },
      ],
      [
        'missing staging value',
        {
          key: 'str_a',
          type: 'string',
          values: { development: 'a', production: 'c' },
          confirmProduction: true,
        },
      ],
      [
        'invalid key uppercase',
        {
          key: 'DarkMode',
          type: 'boolean',
          values: { development: false, staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'invalid key starting with digit',
        {
          key: '1flag',
          type: 'boolean',
          values: { development: false, staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'unexpected ownerId field',
        {
          key: 'ok_key',
          type: 'boolean',
          ownerId: ACTOR_B,
          values: { development: false, staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'unexpected actorId field',
        {
          key: 'ok_key',
          type: 'boolean',
          actorId: ACTOR_B,
          values: { development: false, staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'unexpected timestamp field',
        {
          key: 'ok_key',
          type: 'boolean',
          createdAt: NOW.toISOString(),
          values: { development: false, staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'unexpected extra environment',
        {
          key: 'ok_key',
          type: 'boolean',
          values: {
            development: false,
            staging: false,
            production: false,
            qa: false,
          },
          confirmProduction: true,
        },
      ],
    ])('should reject invalid configuration input (%s)', async (_label, payload) => {
      const sessionSpy = vi.spyOn(mongoose, 'startSession');

      await expect(
        createConfigurationSetting(ACTOR_A, PROJECT_A, payload),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      expect(sessionSpy).not.toHaveBeenCalled();
    });

    it('should allow identical keys across different projects and reject duplicates within the same project', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      // Different project succeeds with same key
      vi.spyOn(Project, 'findOne')
        .mockReturnValueOnce(mockQueryChain({ _id: PROJECT_A }))
        .mockReturnValueOnce(mockQueryChain({ _id: PROJECT_B }));
      vi.spyOn(Setting, 'findOne')
        .mockReturnValueOnce(mockQueryChain(null))
        .mockReturnValueOnce(mockQueryChain(null));
      vi.spyOn(Setting, 'create').mockImplementation(async ([data]) => [
        { _id: SETTING_ID, ...data, createdAt: NOW, updatedAt: NOW },
      ]);

      const a = await createFeatureFlag(ACTOR_A, PROJECT_A, {
        key: 'dark_mode',
        confirmProduction: true,
      });
      const b = await createFeatureFlag(ACTOR_B, PROJECT_B, {
        key: 'dark_mode',
        confirmProduction: true,
      });
      expect(a.projectId).toBe(PROJECT_A);
      expect(b.projectId).toBe(PROJECT_B);

      // Duplicate within same project returns 409
      vi.spyOn(Project, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: PROJECT_A }),
      );
      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: SETTING_ID }),
      );

      await expect(
        createFeatureFlag(ACTOR_A, PROJECT_A, {
          key: 'dark_mode',
          confirmProduction: true,
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'SETTING_KEY_ALREADY_EXISTS' });

      // Concurrent 11000 error returns 409
      vi.spyOn(Project, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: PROJECT_A }),
      );
      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      vi.spyOn(Setting, 'create').mockRejectedValueOnce(
        Object.assign(new Error('E11000 duplicate key'), { code: 11000 }),
      );

      await expect(
        createFeatureFlag(ACTOR_A, PROJECT_A, {
          key: 'dark_mode',
          confirmProduction: true,
        }),
      ).rejects.toMatchObject({ statusCode: 409, code: 'SETTING_KEY_ALREADY_EXISTS' });
    });
  });

  describe('Listing, Retrieval and Ownership Isolation', () => {
    it('should list and retrieve settings scoped to an owned project', async () => {
      const settingDoc = {
        _id: SETTING_ID,
        projectId: PROJECT_A,
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        description: 'Theme flag',
        values: { development: true, staging: false, production: false },
        createdAt: NOW,
        updatedAt: LATER,
      };

      const projectSpy = vi
        .spyOn(Project, 'findOne')
        .mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      const findSpy = vi
        .spyOn(Setting, 'find')
        .mockReturnValue(mockQueryChain([settingDoc]));

      const list = await listProjectSettings(ACTOR_A, PROJECT_A);
      expect(projectSpy).toHaveBeenCalledWith({ _id: PROJECT_A, ownerId: ACTOR_A });
      expect(findSpy).toHaveBeenCalledWith({ projectId: PROJECT_A });
      expect(list).toHaveLength(1);
      expect(list[0].key).toBe('dark_mode');

      const findOneSpy = vi
        .spyOn(Setting, 'findOne')
        .mockReturnValue(mockQueryChain(settingDoc));

      const single = await getProjectSetting(ACTOR_A, PROJECT_A, 'dark_mode');
      expect(findOneSpy).toHaveBeenCalledWith({ projectId: PROJECT_A, key: 'dark_mode' });
      expect(single.id).toBe(SETTING_ID);
    });

    it('should return 404 when project is inaccessible or setting does not exist', async () => {
      vi.spyOn(Project, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      const settingFindSpy = vi.spyOn(Setting, 'find');

      await expect(listProjectSettings(ACTOR_B, PROJECT_A)).rejects.toMatchObject({
        statusCode: 404,
        code: 'PROJECT_NOT_FOUND',
      });
      expect(settingFindSpy).not.toHaveBeenCalled();

      vi.spyOn(Project, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: PROJECT_A }),
      );
      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(mockQueryChain(null));

      await expect(
        getProjectSetting(ACTOR_A, PROJECT_A, 'missing_key'),
      ).rejects.toMatchObject({
        statusCode: 404,
        code: 'SETTING_NOT_FOUND',
      });
    });

    it('should enforce ownership even when confirmProduction: true is provided', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain(null));
      const deleteSpy = vi.spyOn(Setting, 'findOneAndDelete');

      await expect(
        deleteSetting(ACTOR_B, PROJECT_A, 'dark_mode', { confirmProduction: true }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PROJECT_NOT_FOUND' });

      expect(deleteSpy).not.toHaveBeenCalled();

      vi.spyOn(Project, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
      await expect(
        updateSettingValue(ACTOR_B, PROJECT_A, 'dark_mode', {
          environment: 'production',
          value: true,
          confirmProduction: true,
        }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PROJECT_NOT_FOUND' });

      vi.spyOn(Project, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      await expect(
        updateSettingDescription(ACTOR_B, PROJECT_A, 'dark_mode', {
          description: 'Unauthorized edit',
        }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'PROJECT_NOT_FOUND' });

      expect(updateSpy).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalledTimes(3);
    });
  });

  describe('Environment Updates, Description Updates and Deletion', () => {
    const existingFlag = {
      _id: SETTING_ID,
      projectId: PROJECT_A,
      key: 'dark_mode',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Theme flag',
      values: { development: true, staging: false, production: false },
      createdAt: NOW,
      updatedAt: NOW,
    };

    it('should use targeted $set for a single environment update and record audit log', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      const projectChain = mockQueryChain({ _id: PROJECT_A });
      const settingChain = mockQueryChain(existingFlag);
      vi.spyOn(Project, 'findOne').mockReturnValue(projectChain);
      vi.spyOn(Setting, 'findOne').mockReturnValue(settingChain);

      const updatedFlag = {
        ...existingFlag,
        values: { ...existingFlag.values, staging: true },
        updatedAt: LATER,
      };
      const updateSpy = vi
        .spyOn(Setting, 'findOneAndUpdate')
        .mockReturnValue(mockQueryChain(updatedFlag));
      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
        environment: 'staging',
        value: true,
      });

      expect(projectChain.session).toHaveBeenCalledWith(session);
      expect(settingChain.session).toHaveBeenCalledWith(session);
      expect(updateSpy).toHaveBeenCalledWith(
        { _id: SETTING_ID, projectId: PROJECT_A },
        { $set: { 'values.staging': true } },
        { returnDocument: 'after', runValidators: true, session },
      );
      expect(auditSpy).toHaveBeenCalledWith(
        [
          {
            projectId: PROJECT_A,
            actorId: ACTOR_A,
            key: 'dark_mode',
            action: 'updated',
            environments: ['staging'],
            before: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Theme flag',
              values: { development: true, staging: false, production: false },
            },
            after: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Theme flag',
              values: { development: true, staging: true, production: false },
            },
          },
        ],
        { session },
      );
      expect(result.values).toEqual({
        development: true,
        staging: true,
        production: false,
      });
    });

    it('should require literal confirmProduction: true for production updates and reject immutable/unknown fields', async () => {
      const sessionSpy = vi.spyOn(mongoose, 'startSession');

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'production',
          value: true,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'production',
          value: true,
          confirmProduction: 'true',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'production',
          value: true,
          confirmProduction: 1,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'production',
          value: true,
          confirmProduction: false,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'qa',
          value: true,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      for (const immutableField of [
        { projectId: PROJECT_B },
        { key: 'other_key' },
        { kind: 'configuration' },
        { type: 'string' },
      ]) {
        await expect(
          updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
            environment: 'staging',
            value: true,
            ...immutableField,
          }),
        ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

        await expect(
          updateSettingDescription(ACTOR_A, PROJECT_A, 'dark_mode', {
            description: 'Updated',
            ...immutableField,
          }),
        ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
      }

      expect(sessionSpy).not.toHaveBeenCalled();
    });

    it('should allow development updates without confirmProduction and produce independent audit snapshots', async () => {
      const sourceFlag = {
        ...existingFlag,
        values: { ...existingFlag.values },
      };
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(sourceFlag));

      const updatedDoc = {
        ...sourceFlag,
        values: { ...sourceFlag.values, development: false },
        updatedAt: LATER,
      };
      const updateSpy = vi
        .spyOn(Setting, 'findOneAndUpdate')
        .mockReturnValue(mockQueryChain(updatedDoc));
      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
        environment: 'development',
        value: false,
      });

      // Mutate returned and source objects after update to confirm snapshot isolation
      result.values.development = true;
      sourceFlag.values.development = false;
      updatedDoc.values.development = true;

      const auditEntry = auditSpy.mock.calls[0][0][0];
      expect(updateSpy).toHaveBeenCalledWith(
        { _id: SETTING_ID, projectId: PROJECT_A },
        { $set: { 'values.development': false } },
        { returnDocument: 'after', runValidators: true, session },
      );
      expect(auditEntry.before.values.development).toBe(true);
      expect(auditEntry.after.values.development).toBe(false);
    });

    it('should reject mismatched runtime JSON type on environment update', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
      const auditSpy = vi.spyOn(AuditLog, 'create');

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'staging',
          value: 'false',
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      expect(updateSpy).not.toHaveBeenCalled();
      expect(auditSpy).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it('should skip write and audit event for unchanged environment and description values', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
      const auditSpy = vi.spyOn(AuditLog, 'create');

      const valResult = await updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
        environment: 'staging',
        value: false,
      });
      expect(valResult.updatedAt).toBe(NOW.toISOString());

      const descResult = await updateSettingDescription(ACTOR_A, PROJECT_A, 'dark_mode', {
        description: '  Theme flag  ',
      });
      expect(descResult.description).toBe('Theme flag');

      expect(updateSpy).not.toHaveBeenCalled();
      expect(auditSpy).not.toHaveBeenCalled();
    });

    it('should update description without requiring confirmProduction and log empty environments array', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      const projectChain = mockQueryChain({ _id: PROJECT_A });
      const settingChain = mockQueryChain(existingFlag);
      vi.spyOn(Project, 'findOne').mockReturnValue(projectChain);
      vi.spyOn(Setting, 'findOne').mockReturnValue(settingChain);

      const updatedFlag = {
        ...existingFlag,
        description: 'Updated theme description',
        updatedAt: LATER,
      };
      const updateSpy = vi
        .spyOn(Setting, 'findOneAndUpdate')
        .mockReturnValue(mockQueryChain(updatedFlag));
      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await updateSettingDescription(ACTOR_A, PROJECT_A, 'dark_mode', {
        description: '  Updated theme description  ',
      });

      expect(projectChain.session).toHaveBeenCalledWith(session);
      expect(settingChain.session).toHaveBeenCalledWith(session);
      expect(updateSpy).toHaveBeenCalledWith(
        { _id: SETTING_ID, projectId: PROJECT_A },
        { $set: { description: 'Updated theme description' } },
        { returnDocument: 'after', runValidators: true, session },
      );
      expect(auditSpy).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            action: 'updated',
            environments: [],
            before: expect.objectContaining({ description: 'Theme flag' }),
            after: expect.objectContaining({ description: 'Updated theme description' }),
          }),
        ],
        { session },
      );
      expect(result.description).toBe('Updated theme description');
    });

    it('should hard-delete setting with confirmProduction: true and retain before snapshot with after: null', async () => {
      await expect(
        deleteSetting(ACTOR_A, PROJECT_A, 'dark_mode', {}),
      ).rejects.toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });

      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      const projectChain = mockQueryChain({ _id: PROJECT_A });
      const settingChain = mockQueryChain(existingFlag);
      vi.spyOn(Project, 'findOne').mockReturnValue(projectChain);
      vi.spyOn(Setting, 'findOne').mockReturnValue(settingChain);
      const deleteSpy = vi
        .spyOn(Setting, 'findOneAndDelete')
        .mockReturnValue(mockQueryChain(existingFlag));
      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await deleteSetting(ACTOR_A, PROJECT_A, 'dark_mode', {
        confirmProduction: true,
      });

      expect(result).toEqual({ key: 'dark_mode', projectId: PROJECT_A });
      expect(projectChain.session).toHaveBeenCalledWith(session);
      expect(settingChain.session).toHaveBeenCalledWith(session);
      expect(deleteSpy).toHaveBeenCalledWith(
        { _id: SETTING_ID, projectId: PROJECT_A },
        { session },
      );
      expect(auditSpy).toHaveBeenCalledWith(
        [
          {
            projectId: PROJECT_A,
            actorId: ACTOR_A,
            key: 'dark_mode',
            action: 'deleted',
            environments: ['development', 'staging', 'production'],
            before: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Theme flag',
              values: { development: true, staging: false, production: false },
            },
            after: null,
          },
        ],
        { session },
      );
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });
  });

  describe('Transaction Error Handling and Cleanup', () => {
    const existingFlag = {
      _id: SETTING_ID,
      projectId: PROJECT_A,
      key: 'dark_mode',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Theme flag',
      values: { development: false, staging: false, production: false },
      createdAt: NOW,
      updatedAt: NOW,
    };

    it('should propagate setting mutation failure without creating an audit event and release session', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockRejectedValue(new Error('Write conflict')),
        }),
      });
      const auditSpy = vi.spyOn(AuditLog, 'create');

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'staging',
          value: true,
        }),
      ).rejects.toThrow('Write conflict');

      expect(auditSpy).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it('should propagate audit insertion failure inside transaction and release session', async () => {
      const session = createMockSession();
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValue(
        mockQueryChain({
          ...existingFlag,
          values: { ...existingFlag.values, staging: true },
        }),
      );
      vi.spyOn(AuditLog, 'create').mockRejectedValue(new Error('Audit write failed'));

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'staging',
          value: true,
        }),
      ).rejects.toThrow('Audit write failed');

      expect(session.withTransaction).toHaveBeenCalledTimes(1);
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it('should not reuse stale snapshots when transaction callback retries', async () => {
      let attempt = 0;
      const session = {
        withTransaction: vi.fn(async (callback) => {
          attempt = 1;
          await expect(callback()).rejects.toThrow('TransientWriteConflict');
          attempt = 2;
          return callback();
        }),
        endSession: vi.fn().mockResolvedValue(undefined),
      };
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne')
        .mockReturnValueOnce(mockQueryChain({ _id: PROJECT_A }))
        .mockReturnValueOnce(mockQueryChain({ _id: PROJECT_A }));

      const staleFlag = {
        ...existingFlag,
        description: 'Stale v1',
        values: { development: false, staging: false, production: false },
      };
      const freshFlag = {
        ...existingFlag,
        description: 'Fresh v2',
        values: { development: true, staging: false, production: false },
      };
      vi.spyOn(Setting, 'findOne')
        .mockReturnValueOnce(mockQueryChain(staleFlag))
        .mockReturnValueOnce(mockQueryChain(freshFlag));

      vi.spyOn(Setting, 'findOneAndUpdate')
        .mockReturnValueOnce({
          select: vi.fn().mockReturnValue({
            lean: vi.fn().mockRejectedValue(new Error('TransientWriteConflict')),
          }),
        })
        .mockReturnValueOnce(
          mockQueryChain({
            ...freshFlag,
            values: { development: true, staging: true, production: false },
            updatedAt: LATER,
          }),
        );

      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const result = await updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
        environment: 'staging',
        value: true,
      });

      expect(attempt).toBe(2);
      expect(auditSpy).toHaveBeenCalledTimes(1);
      expect(auditSpy.mock.calls[0][0][0].before).toEqual({
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        description: 'Fresh v2',
        values: { development: true, staging: false, production: false },
      });
      expect(result.description).toBe('Fresh v2');
      expect(result.values.development).toBe(true);
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it('should reject and release session when transaction commit fails', async () => {
      const session = {
        withTransaction: vi.fn(async (callback) => {
          await callback();
          throw new Error('Commit failed');
        }),
        endSession: vi.fn().mockResolvedValue(undefined),
      };
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValue(
        mockQueryChain({
          ...existingFlag,
          values: { ...existingFlag.values, staging: true },
        }),
      );
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'staging',
          value: true,
        }),
      ).rejects.toThrow('Commit failed');

      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it('should rethrow the exact non-duplicate error and await session.endSession exactly once', async () => {
      const originalError = new Error('Non-duplicate transaction failure');
      let endSessionSettled = false;

      const session = {
        withTransaction: vi.fn(async (callback) => callback()),
        endSession: vi.fn(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          endSessionSettled = true;
        }),
      };
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_A }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(existingFlag));
      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValue(
        mockQueryChain({
          ...existingFlag,
          values: { ...existingFlag.values, staging: true },
        }),
      );
      vi.spyOn(AuditLog, 'create').mockRejectedValue(originalError);

      await expect(
        updateSettingValue(ACTOR_A, PROJECT_A, 'dark_mode', {
          environment: 'staging',
          value: true,
        }),
      ).rejects.toBe(originalError);

      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(endSessionSettled).toBe(true);
    });
  });
});
