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

const TEST_JWT_SECRET = 'test-only-config-route-secret-at-least-32-bytes!';
const OWNER_A_ID = '507f1f77bcf86cd799439011';
const OWNER_B_ID = '507f1f77bcf86cd799439022';
const PROJECT_ID = '607f1f77bcf86cd7994390aa';
const NOW = new Date('2026-12-25T12:00:00.000Z');

let app;
let User;
let Project;
let Setting;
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

function authCookieFor(userId) {
  return `${AUTH_COOKIE_NAME}=${signAuthToken(userId)}`;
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

describe('Consumer Configuration API (GET /api/v1/projects/:projectId/config)', () => {
  const basePath = `/api/v1/projects/${PROJECT_ID}/config`;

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

  it('should return 401 for unauthenticated requests', async () => {
    const projectSpy = vi.spyOn(Project, 'findOne');
    const settingSpy = vi.spyOn(Setting, 'find');

    const response = await request(app).get(`${basePath}?environment=staging`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(settingSpy).not.toHaveBeenCalled();
  });

  it('should return 400 for invalid project IDs and include no-store cache headers', async () => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');

    const response = await request(app)
      .get('/api/v1/projects/invalid-id/config?environment=staging')
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.headers['cache-control']).toBe(
      'no-store, no-cache, must-revalidate, private',
    );
    expect(projectSpy).not.toHaveBeenCalled();
  });

  it('should return 404 for inaccessible or missing projects and skip setting queries', async () => {
    mockAuthenticatedUser(ownerB);
    const projectSpy = vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain(null));
    const settingSpy = vi.spyOn(Setting, 'find');

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_B_ID));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(projectSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });
    expect(settingSpy).not.toHaveBeenCalled();
  });

  it('should separate flags and settings, preserve types and falsy values, isolate environment, and omit metadata', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));

    const settingChain = mockQueryChain([
      {
        _id: '707f1f77bcf86cd799439001',
        projectId: PROJECT_ID,
        key: 'dark_mode',
        kind: 'feature_flag',
        type: 'boolean',
        description: 'secret internal note',
        values: {
          development: false,
          staging: true,
          production: false,
        },
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        key: 'empty_text',
        kind: 'configuration',
        values: { staging: '' },
      },
      {
        key: 'maintenance_mode',
        kind: 'feature_flag',
        values: { staging: false, production: true },
      },
      {
        key: 'max_upload_size',
        kind: 'configuration',
        values: { staging: 50, production: 10 },
      },
      {
        key: 'retry_limit',
        kind: 'configuration',
        values: { staging: 0 },
      },
      {
        key: 'show_banner',
        kind: 'configuration',
        values: { staging: true },
      },
      {
        key: 'welcome_message',
        kind: 'configuration',
        values: { staging: 'Welcome Tester', production: 'Welcome Prod' },
      },
    ]);
    const findSpy = vi.spyOn(Setting, 'find').mockReturnValue(settingChain);

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({ projectId: PROJECT_ID });
    expect(settingChain.select).toHaveBeenCalledWith({
      _id: 0,
      key: 1,
      kind: 1,
      'values.staging': 1,
    });
    expect(settingChain.sort).toHaveBeenCalledWith({ key: 1 });

    expect(response.headers['cache-control']).toBe(
      'no-store, no-cache, must-revalidate, private',
    );
    expect(response.headers.pragma).toBe('no-cache');
    expect(response.headers.expires).toBe('0');

    expect(response.body).toEqual({
      success: true,
      data: {
        flags: {
          dark_mode: true,
          maintenance_mode: false,
        },
        settings: {
          empty_text: '',
          max_upload_size: 50,
          retry_limit: 0,
          show_banner: true,
          welcome_message: 'Welcome Tester',
        },
      },
    });

    expect(Object.keys(response.body.data).sort()).toEqual(['flags', 'settings']);
    expect(response.text).not.toContain('Welcome Prod');
    expect(response.text).not.toContain('secret internal note');
    expect(response.text).not.toContain('projectId');
    expect(response.text).not.toContain('ownerId');
    expect(response.text).not.toContain('actorId');
    expect(response.text).not.toContain('createdAt');
    expect(response.text).not.toContain('updatedAt');
    expect(response.text).not.toContain('707f1f77bcf86cd799439001');
  });

  it('should preserve valid keys named constructor and prototype safely while skipping invalid keys and missing environments', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Setting, 'find').mockReturnValue(
      mockQueryChain([
        { key: '__proto__', kind: 'configuration', values: { staging: 'bad' } },
        {
          key: 'constructor',
          kind: 'configuration',
          values: { staging: 'custom-value' },
        },
        { key: 'prototype', kind: 'feature_flag', values: { staging: true } },
        { key: 'Invalid-Key', kind: 'feature_flag', values: { staging: true } },
        { key: 'missing_env_flag', kind: 'feature_flag', values: { production: true } },
        { key: 'valid_flag', kind: 'feature_flag', values: { staging: false } },
      ]),
    );

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(Object.hasOwn(response.body.data.flags, 'prototype')).toBe(true);
    expect(response.body.data.flags.prototype).toBe(true);
    expect(response.body.data.flags.valid_flag).toBe(false);
    expect(Object.keys(response.body.data.flags)).toEqual(['prototype', 'valid_flag']);
    expect(Object.hasOwn(response.body.data.settings, 'constructor')).toBe(true);
    expect(response.body.data.settings.constructor).toBe('custom-value');
    expect(Object.keys(response.body.data.settings)).toEqual(['constructor']);
    expect(Object.prototype.constructor).toBe(Object);
    expect(Object.prototype.prototype).toBeUndefined();
  });

  it('should return empty flags and settings objects when a project has no settings', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Setting, 'find').mockReturnValue(mockQueryChain([]));

    const response = await request(app)
      .get(`${basePath}?environment=development`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: {
        flags: {},
        settings: {},
      },
    });
  });

  it.each([
    ['missing environment', ''],
    ['empty environment', '?environment='],
    ['unknown environment', '?environment=local'],
    ['repeated environment', '?environment=staging&environment=production'],
    ['nested operator param', '?environment[$ne]=production'],
    ['unexpected query param', '?environment=staging&format=json'],
    ['client-supplied ownerId', `?environment=staging&ownerId=${OWNER_B_ID}`],
    ['client-supplied actorId', `?environment=staging&actorId=${OWNER_B_ID}`],
  ])('should reject invalid query (%s) with 400 before querying', async (_label, qs) => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');
    const settingSpy = vi.spyOn(Setting, 'find');

    const response = await request(app)
      .get(`${basePath}${qs}`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(settingSpy).not.toHaveBeenCalled();
  });

  it('should return a sanitized 500 error on unexpected database failure', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Setting, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockRejectedValue(new Error('sensitive db stack info')),
        }),
      }),
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .get(`${basePath}?environment=production`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
    expect(response.text).not.toContain('sensitive db stack info');
    expect(consoleSpy).toHaveBeenCalled();
  });
});
