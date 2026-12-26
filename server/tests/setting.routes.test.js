import mongoose from 'mongoose';
import request from 'supertest';
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
} from 'vitest';

const TEST_JWT_SECRET = 'test-only-settings-route-secret-at-least-32-bytes!';
const OWNER_A_ID = '507f1f77bcf86cd799439011';
const OWNER_B_ID = '507f1f77bcf86cd799439022';
const PROJECT_ID = '607f1f77bcf86cd7994390aa';
const SETTING_ID = '707f1f77bcf86cd7994390cc';
const NOW = new Date('2026-12-25T12:00:00.000Z');
const LATER = new Date('2026-12-25T12:05:00.000Z');

let app;
let User;
let Project;
let Setting;
let AuditLog;
let AUTH_COOKIE_NAME;
let signAuthToken;
let previousJwtSecret;
let previousJwtExpiresIn;

const ownerA = {
  _id: OWNER_A_ID,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: NOW,
};

const ownerB = {
  _id: OWNER_B_ID,
  name: 'Grace Hopper',
  email: 'grace@example.com',
  createdAt: NOW,
};

const baseFlag = {
  _id: SETTING_ID,
  projectId: PROJECT_ID,
  key: 'dark_mode',
  kind: 'feature_flag',
  type: 'boolean',
  description: 'Enable dark theme',
  values: { development: true, staging: false, production: false },
  createdAt: NOW,
  updatedAt: NOW,
};

const stagingEnabledFlag = {
  ...baseFlag,
  values: { development: false, staging: true, production: false },
};

const configDoc = {
  _id: '707f1f77bcf86cd7994390dd',
  projectId: PROJECT_ID,
  key: 'welcome_message',
  kind: 'configuration',
  type: 'string',
  description: 'Homepage welcome message',
  values: { development: 'Hello Dev', staging: 'Hello Staging', production: 'Welcome' },
  createdAt: NOW,
  updatedAt: NOW,
};

function authCookieFor(userId) {
  return `${AUTH_COOKIE_NAME}=${signAuthToken(userId)}`;
}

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

function mockAuthenticatedUser(userDoc = ownerA) {
  return vi.spyOn(User, 'findById').mockReturnValue(mockQueryChain(userDoc));
}

describe('Settings HTTP API (/api/v1/projects/:projectId/settings)', () => {
  const basePath = `/api/v1/projects/${PROJECT_ID}/settings`;

  beforeAll(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    previousJwtExpiresIn = process.env.JWT_EXPIRES_IN;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';

    vi.resetModules();
    ({ default: app } = await import('../src/app.js'));
    ({ default: User } = await import('../src/models/User.js'));
    ({ default: Project } = await import('../src/models/Project.js'));
    ({ default: Setting } = await import('../src/models/Setting.js'));
    ({ default: AuditLog } = await import('../src/models/AuditLog.js'));
    ({ AUTH_COOKIE_NAME, signAuthToken } = await import('../src/utils/jwt.js'));
  });

  afterAll(() => {
    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousJwtSecret;
    }

    if (previousJwtExpiresIn === undefined) {
      delete process.env.JWT_EXPIRES_IN;
    } else {
      process.env.JWT_EXPIRES_IN = previousJwtExpiresIn;
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Authentication, Origin Verification and Project Compatibility', () => {
    it('should return 401 for unauthenticated requests across all settings endpoints', async () => {
      const responses = await Promise.all([
        request(app).post(basePath).send({
          key: 'dark_mode',
          kind: 'feature_flag',
          confirmProduction: true,
        }),
        request(app).get(basePath),
        request(app).get(`${basePath}/dark_mode`),
        request(app)
          .patch(`${basePath}/dark_mode/value`)
          .send({ environment: 'staging', value: true }),
        request(app)
          .patch(`${basePath}/dark_mode/description`)
          .send({ description: 'Updated' }),
        request(app).delete(`${basePath}/dark_mode`).send({ confirmProduction: true }),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe('UNAUTHORIZED');
      }
    });

    it('should reject disallowed browser origins on setting mutations', async () => {
      const cookie = authCookieFor(OWNER_A_ID);
      const responses = await Promise.all([
        request(app)
          .post(basePath)
          .set('Cookie', cookie)
          .set('Origin', 'https://evil.example.com')
          .send({ key: 'dark_mode', kind: 'feature_flag', confirmProduction: true }),
        request(app)
          .patch(`${basePath}/dark_mode/value`)
          .set('Cookie', cookie)
          .set('Origin', 'https://evil.example.com')
          .send({ environment: 'staging', value: true }),
        request(app)
          .patch(`${basePath}/dark_mode/description`)
          .set('Cookie', cookie)
          .set('Origin', 'https://evil.example.com')
          .send({ description: 'Blocked' }),
        request(app)
          .delete(`${basePath}/dark_mode`)
          .set('Cookie', cookie)
          .set('Origin', 'https://evil.example.com')
          .send({ confirmProduction: true }),
      ]);

      for (const response of responses) {
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe('FORBIDDEN_ORIGIN');
      }
    });

    it('should keep existing project endpoints working and run authenticate once per request', async () => {
      const findByIdSpy = mockAuthenticatedUser(ownerA);
      vi.spyOn(Project, 'findOne').mockReturnValue(
        mockQueryChain({
          _id: PROJECT_ID,
          name: 'SkillSwap',
          description: 'Demo',
          ownerId: OWNER_A_ID,
          createdAt: NOW,
          updatedAt: NOW,
        }),
      );

      const projectRes = await request(app)
        .get(`/api/v1/projects/${PROJECT_ID}`)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(projectRes.status).toBe(200);
      expect(projectRes.body.data.project.id).toBe(PROJECT_ID);

      findByIdSpy.mockClear();
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'find').mockReturnValue(mockQueryChain([]));

      const settingsRes = await request(app)
        .get(basePath)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(settingsRes.status).toBe(200);
      expect(findByIdSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/v1/projects/:projectId/settings', () => {
    it('should create a feature flag defaulting to false across all environments', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(null));
      const createSpy = vi
        .spyOn(Setting, 'create')
        .mockImplementation(async ([data]) => [
          { _id: SETTING_ID, ...data, createdAt: NOW, updatedAt: NOW },
        ]);
      const auditSpy = vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const response = await request(app)
        .post(basePath)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .set('Origin', 'http://localhost:5173')
        .send({
          key: 'dark_mode',
          kind: 'feature_flag',
          description: 'Enable dark theme',
          confirmProduction: true,
        });

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        success: true,
        data: {
          setting: {
            id: SETTING_ID,
            projectId: PROJECT_ID,
            key: 'dark_mode',
            kind: 'feature_flag',
            type: 'boolean',
            description: 'Enable dark theme',
            values: { development: false, staging: false, production: false },
            createdAt: NOW.toISOString(),
            updatedAt: NOW.toISOString(),
          },
        },
      });
      expect(createSpy.mock.calls[0][0][0]).not.toHaveProperty('confirmProduction');
      expect(auditSpy).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            projectId: PROJECT_ID,
            actorId: OWNER_A_ID,
            action: 'created',
            before: null,
          }),
        ],
        { session },
      );
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        'string',
        {
          development: '',
          staging: 'Hello Staging',
          production: 'Welcome',
        },
      ],
      [
        'number',
        {
          development: 0,
          staging: 5,
          production: 10,
        },
      ],
      [
        'boolean',
        {
          development: false,
          staging: true,
          production: false,
        },
      ],
    ])(
      'should create a %s configuration setting preserving false, 0 and empty string',
      async (type, values) => {
        const session = createMockSession();
        mockAuthenticatedUser(ownerA);
        vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
        vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
        vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(null));
        vi.spyOn(Setting, 'create').mockImplementation(async ([data]) => [
          { _id: SETTING_ID, ...data, createdAt: NOW, updatedAt: NOW },
        ]);
        vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

        const response = await request(app)
          .post(basePath)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({
            key: `cfg_${type}`,
            kind: 'configuration',
            type,
            description: `${type} setting`,
            values,
            confirmProduction: true,
          });

        expect(response.status).toBe(201);
        expect(response.body.data.setting.kind).toBe('configuration');
        expect(response.body.data.setting.type).toBe(type);
        expect(response.body.data.setting.values).toEqual(values);
      },
    );

    it.each([
      ['missing confirmProduction on flag', { key: 'dark_mode', kind: 'feature_flag' }],
      [
        'missing confirmProduction on config',
        {
          key: 'welcome_message',
          kind: 'configuration',
          type: 'string',
          values: { development: 'a', staging: 'b', production: 'c' },
        },
      ],
      ['invalid kind', { key: 'dark_mode', kind: 'experiment', confirmProduction: true }],
      ['missing kind', { key: 'dark_mode', confirmProduction: true }],
      [
        'unexpected field on flag',
        {
          key: 'dark_mode',
          kind: 'feature_flag',
          values: { development: true, staging: true, production: true },
          confirmProduction: true,
        },
      ],
      [
        'client-supplied actorId',
        {
          key: 'dark_mode',
          kind: 'feature_flag',
          actorId: OWNER_B_ID,
          confirmProduction: true,
        },
      ],
      [
        'client-supplied ownerId',
        {
          key: 'dark_mode',
          kind: 'feature_flag',
          ownerId: OWNER_B_ID,
          confirmProduction: true,
        },
      ],
      [
        'client-supplied createdAt',
        {
          key: 'dark_mode',
          kind: 'feature_flag',
          createdAt: NOW.toISOString(),
          confirmProduction: true,
        },
      ],
      [
        'string "false" for boolean config',
        {
          key: 'bool_cfg',
          kind: 'configuration',
          type: 'boolean',
          values: { development: 'false', staging: false, production: false },
          confirmProduction: true,
        },
      ],
      [
        'numeric string for number config',
        {
          key: 'num_cfg',
          kind: 'configuration',
          type: 'number',
          values: { development: '42', staging: 42, production: 42 },
          confirmProduction: true,
        },
      ],
      [
        'invalid key format',
        { key: 'InvalidKey', kind: 'feature_flag', confirmProduction: true },
      ],
    ])(
      'should reject invalid creation request (%s) without DB mutations',
      async (_label, body) => {
        mockAuthenticatedUser(ownerA);
        const sessionSpy = vi.spyOn(mongoose, 'startSession');
        const createSpy = vi.spyOn(Setting, 'create');
        const auditSpy = vi.spyOn(AuditLog, 'create');

        const response = await request(app)
          .post(basePath)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send(body);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(sessionSpy).not.toHaveBeenCalled();
        expect(createSpy).not.toHaveBeenCalled();
        expect(auditSpy).not.toHaveBeenCalled();
      },
    );

    it.each([false, 'true', 1])(
      'should reject invalid confirmProduction (%j) on feature flag and configuration creation',
      async (invalidConfirm) => {
        mockAuthenticatedUser(ownerA);
        const sessionSpy = vi.spyOn(mongoose, 'startSession');
        const createSpy = vi.spyOn(Setting, 'create');
        const auditSpy = vi.spyOn(AuditLog, 'create');

        const flagRes = await request(app)
          .post(basePath)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({
            key: 'dark_mode',
            kind: 'feature_flag',
            confirmProduction: invalidConfirm,
          });
        expect(flagRes.status).toBe(400);
        expect(flagRes.body.error.code).toBe('VALIDATION_ERROR');

        const configRes = await request(app)
          .post(basePath)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({
            key: 'welcome_message',
            kind: 'configuration',
            type: 'string',
            values: { development: 'a', staging: 'b', production: 'c' },
            confirmProduction: invalidConfirm,
          });
        expect(configRes.status).toBe(400);
        expect(configRes.body.error.code).toBe('VALIDATION_ERROR');

        expect(sessionSpy).not.toHaveBeenCalled();
        expect(createSpy).not.toHaveBeenCalled();
        expect(auditSpy).not.toHaveBeenCalled();
      },
    );

    it('should return 409 for duplicate setting keys and concurrent 11000 errors', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: SETTING_ID }),
      );
      const createSpy = vi.spyOn(Setting, 'create');
      const auditSpy = vi.spyOn(AuditLog, 'create');

      const response = await request(app)
        .post(basePath)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ key: 'dark_mode', kind: 'feature_flag', confirmProduction: true });

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('SETTING_KEY_ALREADY_EXISTS');
      expect(createSpy).not.toHaveBeenCalled();
      expect(auditSpy).not.toHaveBeenCalled();

      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      createSpy.mockRejectedValueOnce(
        Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }),
      );

      const raceRes = await request(app)
        .post(basePath)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ key: 'dark_mode', kind: 'feature_flag', confirmProduction: true });

      expect(raceRes.status).toBe(409);
      expect(raceRes.body.error.code).toBe('SETTING_KEY_ALREADY_EXISTS');
      expect(raceRes.text).not.toContain('E11000');
      expect(auditSpy).not.toHaveBeenCalled();
    });
  });

  describe('GET list and single setting endpoints', () => {
    it('should return an empty array when an owned project has no settings', async () => {
      mockAuthenticatedUser(ownerA);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      const findChain = mockQueryChain([]);
      const findSpy = vi.spyOn(Setting, 'find').mockReturnValue(findChain);

      const response = await request(app)
        .get(basePath)
        .set('Cookie', authCookieFor(OWNER_A_ID));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          settings: [],
        },
      });
      expect(findSpy).toHaveBeenCalledWith({ projectId: PROJECT_ID });
      expect(findChain.sort).toHaveBeenCalledWith({ key: 1 });
    });

    it('should retrieve an existing setting and return 404 when missing or cross-user', async () => {
      mockAuthenticatedUser(ownerA);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));

      const okRes = await request(app)
        .get(`${basePath}/dark_mode`)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.setting.values).toEqual(baseFlag.values);

      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(null));
      const missingRes = await request(app)
        .get(`${basePath}/missing_key`)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('SETTING_NOT_FOUND');

      mockAuthenticatedUser(ownerB);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain(null));
      const crossUserRes = await request(app)
        .get(`${basePath}/dark_mode`)
        .set('Cookie', authCookieFor(OWNER_B_ID));
      expect(crossUserRes.status).toBe(404);
      expect(crossUserRes.body.error.code).toBe('PROJECT_NOT_FOUND');
    });

    it('should return 400 for invalid project IDs and invalid setting keys', async () => {
      mockAuthenticatedUser(ownerA);
      const projectSpy = vi.spyOn(Project, 'findOne');

      const badProjectRes = await request(app)
        .get('/api/v1/projects/invalid-id/settings')
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(badProjectRes.status).toBe(400);
      expect(badProjectRes.body.error.code).toBe('VALIDATION_ERROR');

      const badKeyRes = await request(app)
        .get(`${basePath}/Bad-Key`)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(badKeyRes.status).toBe(400);
      expect(badKeyRes.body.error.code).toBe('VALIDATION_ERROR');
      expect(projectSpy).not.toHaveBeenCalled();
    });

    it.each([
      ['no filters', '', { projectId: PROJECT_ID }, baseFlag],
      [
        'case-insensitive partial key search',
        '?search=DaRk',
        { projectId: PROJECT_ID, key: { $regex: 'DaRk', $options: 'i' } },
        baseFlag,
      ],
      [
        'trimmed search input',
        '?search=%20%20dark%20%20',
        { projectId: PROJECT_ID, key: { $regex: 'dark', $options: 'i' } },
        baseFlag,
      ],
      ['empty search string', '?search=%20%20', { projectId: PROJECT_ID }, baseFlag],
      [
        'literal regex metacharacter escaping',
        '?search=a.b%2Bc%5B0%5D(x)%24%5E*',
        {
          projectId: PROJECT_ID,
          key: { $regex: 'a\\.b\\+c\\[0\\]\\(x\\)\\$\\^\\*', $options: 'i' },
        },
        baseFlag,
      ],
      [
        'literal backslash, question mark and pipe escaping',
        '?search=a%5Cb%3Fc%7Cd',
        {
          projectId: PROJECT_ID,
          key: { $regex: 'a\\\\b\\?c\\|d', $options: 'i' },
        },
        baseFlag,
      ],
      [
        'feature_flag kind filter',
        '?kind=feature_flag',
        { projectId: PROJECT_ID, kind: 'feature_flag' },
        baseFlag,
      ],
      [
        'configuration kind filter',
        '?kind=configuration',
        { projectId: PROJECT_ID, kind: 'configuration' },
        configDoc,
      ],
      [
        'environment without state preserves full management response',
        '?environment=staging',
        { projectId: PROJECT_ID },
        baseFlag,
      ],
      [
        'enabled staging feature flags (auto-restricts kind to feature_flag)',
        '?environment=staging&state=enabled',
        { projectId: PROJECT_ID, kind: 'feature_flag', 'values.staging': true },
        stagingEnabledFlag,
      ],
      [
        'disabled production feature flags (auto-restricts kind to feature_flag)',
        '?environment=production&state=disabled',
        { projectId: PROJECT_ID, kind: 'feature_flag', 'values.production': false },
        baseFlag,
      ],
      [
        'development environment state filter',
        '?environment=development&state=enabled',
        { projectId: PROJECT_ID, kind: 'feature_flag', 'values.development': true },
        baseFlag,
      ],
      [
        'combined search and kind filter',
        '?search=dark&kind=feature_flag',
        {
          projectId: PROJECT_ID,
          key: { $regex: 'dark', $options: 'i' },
          kind: 'feature_flag',
        },
        baseFlag,
      ],
      [
        'combined search, environment and state filters',
        '?search=dark&environment=staging&state=enabled',
        {
          projectId: PROJECT_ID,
          key: { $regex: 'dark', $options: 'i' },
          kind: 'feature_flag',
          'values.staging': true,
        },
        stagingEnabledFlag,
      ],
      [
        'max 64-character search string',
        `?search=${'a'.repeat(64)}`,
        { projectId: PROJECT_ID, key: { $regex: 'a'.repeat(64), $options: 'i' } },
        baseFlag,
      ],
    ])(
      'should build expected MongoDB query filter for %s',
      async (_label, queryString, expectedFilter, fixtureDoc) => {
        mockAuthenticatedUser(ownerA);
        vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
        const findChain = mockQueryChain([fixtureDoc]);
        const findSpy = vi.spyOn(Setting, 'find').mockReturnValue(findChain);

        const response = await request(app)
          .get(`${basePath}${queryString}`)
          .set('Cookie', authCookieFor(OWNER_A_ID));

        expect(response.status).toBe(200);
        expect(findSpy).toHaveBeenCalledWith(expectedFilter);
        expect(findChain.sort).toHaveBeenCalledWith({ key: 1 });
        expect(response.body.data.settings[0].values).toEqual(fixtureDoc.values);
      },
    );

    it('should return empty array when no settings match filters', async () => {
      mockAuthenticatedUser(ownerA);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      const findSpy = vi.spyOn(Setting, 'find').mockReturnValue(mockQueryChain([]));

      const response = await request(app)
        .get(`${basePath}?search=nonexistent&environment=staging&state=enabled`)
        .set('Cookie', authCookieFor(OWNER_A_ID));

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          settings: [],
        },
      });
      expect(findSpy).toHaveBeenCalledWith({
        projectId: PROJECT_ID,
        key: { $regex: 'nonexistent', $options: 'i' },
        kind: 'feature_flag',
        'values.staging': true,
      });
    });

    it.each([
      ['invalid state', '?environment=staging&state=active'],
      ['invalid kind', '?kind=experiment'],
      ['invalid environment', '?environment=qa&state=enabled'],
      ['invalid environment without state', '?environment=qa'],
      ['state without environment', '?state=enabled'],
      [
        'configuration kind combined with state',
        '?kind=configuration&environment=staging&state=enabled',
      ],
      ['unknown query parameter', '?foo=bar'],
      ['projectId override attempt', `?projectId=${OWNER_B_ID}`],
      ['ownerId override attempt', `?ownerId=${OWNER_B_ID}`],
      ['nested object / operator query key', '?search[$ne]=dark'],
      ['repeated kind parameter (array)', '?kind=feature_flag&kind=configuration'],
      ['repeated search parameter (array)', '?search=dark&search=mode'],
      ['oversized search (>64 chars)', `?search=${'a'.repeat(65)}`],
    ])(
      'should reject invalid list query (%s) with HTTP 400 without querying settings',
      async (_label, queryString) => {
        mockAuthenticatedUser(ownerA);
        const projectSpy = vi.spyOn(Project, 'findOne');
        const findSpy = vi.spyOn(Setting, 'find');

        const response = await request(app)
          .get(`${basePath}${queryString}`)
          .set('Cookie', authCookieFor(OWNER_A_ID));

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(projectSpy).not.toHaveBeenCalled();
        expect(findSpy).not.toHaveBeenCalled();
      },
    );

    it('should return 404 when listing filtered settings for another user project', async () => {
      mockAuthenticatedUser(ownerB);
      const projectSpy = vi
        .spyOn(Project, 'findOne')
        .mockReturnValue(mockQueryChain(null));
      const findSpy = vi.spyOn(Setting, 'find');

      const response = await request(app)
        .get(`${basePath}?search=dark&environment=staging&state=enabled`)
        .set('Cookie', authCookieFor(OWNER_B_ID));

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('PROJECT_NOT_FOUND');
      expect(projectSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });
      expect(findSpy).not.toHaveBeenCalled();
    });
  });

  describe('PATCH value, PATCH description and DELETE endpoints', () => {
    it('should update development and staging without confirmProduction', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValueOnce(
        mockQueryChain({
          ...baseFlag,
          values: { ...baseFlag.values, development: false },
          updatedAt: LATER,
        }),
      );
      const devRes = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'development', value: false });
      expect(devRes.status).toBe(200);
      expect(devRes.body.data.setting.values.development).toBe(false);

      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValueOnce(
        mockQueryChain({
          ...baseFlag,
          values: { ...baseFlag.values, staging: true },
          updatedAt: LATER,
        }),
      );
      const stagingRes = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'staging', value: true });
      expect(stagingRes.status).toBe(200);
      expect(stagingRes.body.data.setting.values.staging).toBe(true);
    });

    it('should require confirmProduction: true for production updates and reject wrong types', async () => {
      mockAuthenticatedUser(ownerA);
      const sessionSpy = vi.spyOn(mongoose, 'startSession');

      const missingConfirm = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'production', value: true });
      expect(missingConfirm.status).toBe(400);
      expect(missingConfirm.body.error.code).toBe('VALIDATION_ERROR');
      expect(sessionSpy).not.toHaveBeenCalled();

      const session = createMockSession();
      sessionSpy.mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');

      const wrongType = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'production', value: 'false', confirmProduction: true });
      expect(wrongType.status).toBe(400);
      expect(wrongType.body.error.code).toBe('VALIDATION_ERROR');
      expect(updateSpy).not.toHaveBeenCalled();

      updateSpy.mockReturnValueOnce(
        mockQueryChain({
          ...baseFlag,
          values: { ...baseFlag.values, production: true },
          updatedAt: LATER,
        }),
      );
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const okProd = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'production', value: true, confirmProduction: true });
      expect(okProd.status).toBe(200);
      expect(okProd.body.data.setting.values.production).toBe(true);
    });

    it.each([false, 'true', 1])(
      'should reject invalid confirmProduction (%j) on production value updates',
      async (invalidConfirm) => {
        mockAuthenticatedUser(ownerA);
        const sessionSpy = vi.spyOn(mongoose, 'startSession');
        const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
        const auditSpy = vi.spyOn(AuditLog, 'create');

        const response = await request(app)
          .patch(`${basePath}/dark_mode/value`)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({
            environment: 'production',
            value: true,
            confirmProduction: invalidConfirm,
          });

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(sessionSpy).not.toHaveBeenCalled();
        expect(updateSpy).not.toHaveBeenCalled();
        expect(auditSpy).not.toHaveBeenCalled();
      },
    );

    it('should return 404 for description update on missing setting or inaccessible project', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValueOnce(
        mockQueryChain({ _id: PROJECT_ID }),
      );
      vi.spyOn(Setting, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
      const auditSpy = vi.spyOn(AuditLog, 'create');

      const missingRes = await request(app)
        .patch(`${basePath}/missing_key/description`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ description: 'Updated' });
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('SETTING_NOT_FOUND');

      mockAuthenticatedUser(ownerB);
      vi.spyOn(Project, 'findOne').mockReturnValueOnce(mockQueryChain(null));
      const crossUserRes = await request(app)
        .patch(`${basePath}/dark_mode/description`)
        .set('Cookie', authCookieFor(OWNER_B_ID))
        .send({ description: 'Updated' });
      expect(crossUserRes.status).toBe(404);
      expect(crossUserRes.body.error.code).toBe('PROJECT_NOT_FOUND');

      expect(updateSpy).not.toHaveBeenCalled();
      expect(auditSpy).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalledTimes(2);
    });

    it('should return 200 without DB writes on no-op value and description updates', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      const updateSpy = vi.spyOn(Setting, 'findOneAndUpdate');
      const auditSpy = vi.spyOn(AuditLog, 'create');

      const noopVal = await request(app)
        .patch(`${basePath}/dark_mode/value`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ environment: 'staging', value: false });
      expect(noopVal.status).toBe(200);

      const noopDesc = await request(app)
        .patch(`${basePath}/dark_mode/description`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ description: 'Enable dark theme' });
      expect(noopDesc.status).toBe(200);

      expect(updateSpy).not.toHaveBeenCalled();
      expect(auditSpy).not.toHaveBeenCalled();
    });

    it('should update and clear description without requiring confirmProduction', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValueOnce(
        mockQueryChain({ ...baseFlag, description: 'Redesigned dark theme' }),
      );
      const updateRes = await request(app)
        .patch(`${basePath}/dark_mode/description`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ description: 'Redesigned dark theme' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.setting.description).toBe('Redesigned dark theme');

      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValueOnce(
        mockQueryChain({ ...baseFlag, description: '' }),
      );
      const clearRes = await request(app)
        .patch(`${basePath}/dark_mode/description`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ description: '' });
      expect(clearRes.status).toBe(200);
      expect(clearRes.body.data.setting.description).toBe('');
    });

    it.each([false, 'true', 1])(
      'should reject invalid confirmProduction (%j) on DELETE without DB mutations',
      async (invalidConfirm) => {
        mockAuthenticatedUser(ownerA);
        const sessionSpy = vi.spyOn(mongoose, 'startSession');
        const deleteSpy = vi.spyOn(Setting, 'findOneAndDelete');
        const auditSpy = vi.spyOn(AuditLog, 'create');

        const response = await request(app)
          .delete(`${basePath}/dark_mode`)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({ confirmProduction: invalidConfirm });

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('VALIDATION_ERROR');
        expect(sessionSpy).not.toHaveBeenCalled();
        expect(deleteSpy).not.toHaveBeenCalled();
        expect(auditSpy).not.toHaveBeenCalled();
      },
    );

    it('should require confirmProduction: true for DELETE and return 200 on success', async () => {
      mockAuthenticatedUser(ownerA);
      const sessionSpy = vi.spyOn(mongoose, 'startSession');

      const missingBody = await request(app)
        .delete(`${basePath}/dark_mode`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({});
      expect(missingBody.status).toBe(400);
      expect(missingBody.body.error.code).toBe('VALIDATION_ERROR');
      expect(sessionSpy).not.toHaveBeenCalled();

      const session = createMockSession();
      sessionSpy.mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      vi.spyOn(Setting, 'findOneAndDelete').mockReturnValue(mockQueryChain(baseFlag));
      vi.spyOn(AuditLog, 'create').mockResolvedValue([{}]);

      const deleteRes = await request(app)
        .delete(`${basePath}/dark_mode`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ confirmProduction: true });

      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body).toEqual({
        success: true,
        data: {
          message: 'Setting deleted successfully',
        },
      });
    });

    it('should return sanitized HTTP 500 on transaction or database failure', async () => {
      const session = createMockSession();
      mockAuthenticatedUser(ownerA);
      vi.spyOn(mongoose, 'startSession').mockResolvedValue(session);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Setting, 'findOne').mockReturnValue(mockQueryChain(baseFlag));
      vi.spyOn(Setting, 'findOneAndUpdate').mockReturnValue(
        mockQueryChain({
          ...baseFlag,
          values: { ...baseFlag.values, staging: true },
        }),
      );
      vi.spyOn(AuditLog, 'create').mockRejectedValue(
        new Error('MongoServerError: secret-cluster.mongodb.net failed'),
      );
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      try {
        const response = await request(app)
          .patch(`${basePath}/dark_mode/value`)
          .set('Cookie', authCookieFor(OWNER_A_ID))
          .send({ environment: 'staging', value: true });

        expect(response.status).toBe(500);
        expect(response.body).toEqual({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'An unexpected error occurred',
          },
        });
        expect(response.text).not.toContain('secret-cluster.mongodb.net');
        expect(session.endSession).toHaveBeenCalledTimes(1);
        expect(consoleErrorSpy).toHaveBeenCalledWith('Unexpected server error:', 'Error');
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
