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

const TEST_JWT_SECRET = 'test-only-history-route-secret-at-least-32-bytes!';
const OWNER_A_ID = '507f1f77bcf86cd799439011';
const OWNER_B_ID = '507f1f77bcf86cd799439022';
const PROJECT_ID = '607f1f77bcf86cd7994390aa';
const EVENT_1_ID = '807f1f77bcf86cd799439001';
const EVENT_2_ID = '807f1f77bcf86cd799439002';
const EVENT_3_ID = '807f1f77bcf86cd799439003';
const T1 = new Date('2026-12-25T12:00:00.000Z');
const T2 = new Date('2026-12-25T12:05:00.000Z');

let app;
let User;
let Project;
let AuditLog;
let AUTH_COOKIE_NAME;
let signAuthToken;
let previousJwtSecret;
let previousJwtExpiresIn;

const ownerA = {
  _id: OWNER_A_ID,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: T1,
};

const ownerB = {
  _id: OWNER_B_ID,
  name: 'Grace Hopper',
  email: 'grace@example.com',
  createdAt: T1,
};

function authCookieFor(userId) {
  return `${AUTH_COOKIE_NAME}=${signAuthToken(userId)}`;
}

function mockQueryChain(result) {
  const chain = {
    select: vi.fn(),
    populate: vi.fn(),
    sort: vi.fn(),
    skip: vi.fn(),
    limit: vi.fn(),
    session: vi.fn(),
    lean: vi.fn().mockResolvedValue(result),
  };
  chain.select.mockReturnValue(chain);
  chain.populate.mockReturnValue(chain);
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  chain.session.mockReturnValue(chain);
  return chain;
}

function mockAuthenticatedUser(userDoc = ownerA) {
  return vi.spyOn(User, 'findById').mockReturnValue(mockQueryChain(userDoc));
}

function makeEvent(overrides = {}) {
  return {
    _id: EVENT_1_ID,
    projectId: PROJECT_ID,
    actorId: {
      _id: OWNER_A_ID,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      passwordHash: '$2b$12$shouldNeverLeak',
      tokens: ['secret-token'],
      createdAt: T1,
      __v: 0,
    },
    key: 'dark_mode',
    action: 'updated',
    environments: ['staging'],
    before: {
      key: 'dark_mode',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Enable dark theme',
      values: { development: false, staging: false, production: false },
      internalField: 'hidden',
    },
    after: {
      key: 'dark_mode',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Enable dark theme',
      values: { development: false, staging: true, production: false },
      internalField: 'hidden',
    },
    createdAt: T2,
    __v: 0,
    ...overrides,
  };
}

describe('Audit History API (GET /api/v1/projects/:projectId/history)', () => {
  const basePath = `/api/v1/projects/${PROJECT_ID}/history`;

  beforeAll(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    previousJwtExpiresIn = process.env.JWT_EXPIRES_IN;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';

    vi.resetModules();
    ({ default: app } = await import('../src/app.js'));
    ({ default: User } = await import('../src/models/User.js'));
    ({ default: Project } = await import('../src/models/Project.js'));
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

  it('should return 401 for unauthenticated requests', async () => {
    const projectSpy = vi.spyOn(Project, 'findOne');
    const auditSpy = vi.spyOn(AuditLog, 'find');

    const response = await request(app).get(basePath);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('should return 400 for invalid project IDs before querying MongoDB', async () => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');
    const auditSpy = vi.spyOn(AuditLog, 'find');

    const response = await request(app)
      .get('/api/v1/projects/not-an-object-id/history')
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('should enforce project ownership and return 404 for inaccessible or missing projects', async () => {
    mockAuthenticatedUser(ownerB);
    const projectSpy = vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain(null));
    const countSpy = vi.spyOn(AuditLog, 'countDocuments');
    const findSpy = vi.spyOn(AuditLog, 'find');

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_B_ID));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(projectSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });
    expect(countSpy).not.toHaveBeenCalled();
    expect(findSpy).not.toHaveBeenCalled();
  });

  it('should return newest-first events with deterministic _id tie-breaking and sanitized actor/snapshot fields', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    const countSpy = vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(2);
    const findChain = mockQueryChain([
      makeEvent({ _id: EVENT_3_ID, createdAt: T2 }),
      makeEvent({ _id: EVENT_2_ID, createdAt: T2, action: 'created', before: null }),
    ]);
    const findSpy = vi.spyOn(AuditLog, 'find').mockReturnValue(findChain);

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(countSpy).toHaveBeenCalledWith({ projectId: PROJECT_ID });
    expect(findSpy).toHaveBeenCalledWith({ projectId: PROJECT_ID });
    expect(findChain.select).toHaveBeenCalledWith(
      '_id projectId actorId key action environments before after createdAt',
    );
    expect(findChain.populate).toHaveBeenCalledWith('actorId', '_id name email');
    expect(findChain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(findChain.skip).not.toHaveBeenCalled();
    expect(findChain.limit).toHaveBeenCalledWith(20);

    expect(response.body).toEqual({
      success: true,
      data: {
        events: [
          {
            id: EVENT_3_ID,
            projectId: PROJECT_ID,
            actor: {
              id: OWNER_A_ID,
              name: 'Ada Lovelace',
              email: 'ada@example.com',
            },
            key: 'dark_mode',
            action: 'updated',
            environments: ['staging'],
            before: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Enable dark theme',
              values: { development: false, staging: false, production: false },
            },
            after: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Enable dark theme',
              values: { development: false, staging: true, production: false },
            },
            createdAt: T2.toISOString(),
          },
          {
            id: EVENT_2_ID,
            projectId: PROJECT_ID,
            actor: {
              id: OWNER_A_ID,
              name: 'Ada Lovelace',
              email: 'ada@example.com',
            },
            key: 'dark_mode',
            action: 'created',
            environments: ['staging'],
            before: null,
            after: {
              key: 'dark_mode',
              kind: 'feature_flag',
              type: 'boolean',
              description: 'Enable dark theme',
              values: { development: false, staging: true, production: false },
            },
            createdAt: T2.toISOString(),
          },
        ],
        pagination: {
          total: 2,
          page: 1,
          limit: 20,
          totalPages: 1,
        },
      },
    });

    expect(response.text).not.toContain('passwordHash');
    expect(response.text).not.toContain('secret-token');
    expect(response.text).not.toContain('internalField');
    expect(response.text).not.toContain('__v');
  });

  it('should retain deleted setting history with before snapshot and null after snapshot', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(1);
    const deletedEvent = makeEvent({
      key: 'legacy_banner',
      action: 'deleted',
      environments: ['development', 'staging', 'production'],
      before: {
        key: 'legacy_banner',
        kind: 'configuration',
        type: 'string',
        description: 'Removed banner',
        values: { development: '', staging: 'Beta', production: 'Live' },
      },
      after: null,
    });
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([deletedEvent]));

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body.data.events[0]).toMatchObject({
      key: 'legacy_banner',
      action: 'deleted',
      environments: ['development', 'staging', 'production'],
      before: {
        key: 'legacy_banner',
        kind: 'configuration',
        type: 'string',
        description: 'Removed banner',
        values: { development: '', staging: 'Beta', production: 'Live' },
      },
      after: null,
    });
  });

  it('should return an empty array and totalPages 0 when no audit events exist', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: {
        events: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
          totalPages: 0,
        },
      },
    });
  });

  it('should apply validated pagination skip, limit and totalPages calculation including max limit 100 and past-end pages', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(45);
    const page2Chain = mockQueryChain([makeEvent()]);
    vi.spyOn(AuditLog, 'find').mockReturnValue(page2Chain);

    const page2Res = await request(app)
      .get(`${basePath}?page=2&limit=20`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(page2Res.status).toBe(200);
    expect(page2Chain.skip).toHaveBeenCalledWith(20);
    expect(page2Chain.limit).toHaveBeenCalledWith(20);
    expect(page2Res.body.data.pagination).toEqual({
      total: 45,
      page: 2,
      limit: 20,
      totalPages: 3,
    });

    const maxLimitChain = mockQueryChain([]);
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(120);
    vi.spyOn(AuditLog, 'find').mockReturnValue(maxLimitChain);

    const maxLimitRes = await request(app)
      .get(`${basePath}?page=3&limit=100`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(maxLimitRes.status).toBe(200);
    expect(maxLimitChain.skip).toHaveBeenCalledWith(200);
    expect(maxLimitChain.limit).toHaveBeenCalledWith(100);
    expect(maxLimitRes.body.data.events).toEqual([]);
    expect(maxLimitRes.body.data.pagination).toEqual({
      total: 120,
      page: 3,
      limit: 100,
      totalPages: 2,
    });
  });

  it('should preserve falsy snapshot values (false, 0, empty string) and handle unpopulated actorId safely', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(1);
    vi.spyOn(AuditLog, 'find').mockReturnValue(
      mockQueryChain([
        makeEvent({
          actorId: OWNER_A_ID,
          before: {
            key: 'retry_count',
            kind: 'configuration',
            type: 'number',
            description: '',
            values: { development: 0, staging: 0, production: 0 },
          },
          after: {
            key: 'retry_count',
            kind: 'configuration',
            type: 'number',
            description: '',
            values: { development: 0, staging: 3, production: 0 },
          },
        }),
      ]),
    );

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body.data.events[0].actor).toEqual({ id: OWNER_A_ID });
    expect(response.body.data.events[0].before.values).toEqual({
      development: 0,
      staging: 0,
      production: 0,
    });
    expect(response.body.data.events[0].before.description).toBe('');
  });

  it('should handle missing/deleted actor references gracefully and compute exact-multiple totalPages', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockResolvedValue(40);
    vi.spyOn(AuditLog, 'find').mockReturnValue(
      mockQueryChain([makeEvent({ actorId: null })]),
    );

    const response = await request(app)
      .get(`${basePath}?page=2&limit=20`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body.data.events[0].actor).toBeNull();
    expect(response.body.data.pagination).toEqual({
      total: 40,
      page: 2,
      limit: 20,
      totalPages: 2,
    });
  });

  it.each([
    ['page=0', '?page=0'],
    ['negative page', '?page=-1'],
    ['decimal page', '?page=1.5'],
    ['non-numeric page', '?page=abc'],
    ['leading zero page', '?page=01'],
    ['empty page', '?page='],
    ['limit=0', '?limit=0'],
    ['negative limit', '?limit=-5'],
    ['limit above max 100', '?limit=101'],
    ['decimal limit', '?limit=10.5'],
    ['non-numeric limit', '?limit=ten'],
    ['huge page overflowing safe offset', '?page=900719925474099&limit=100'],
    ['repeated page param', '?page=1&page=2'],
    ['repeated limit param', '?limit=10&limit=20'],
    ['nested operator query key', '?page[$ne]=1'],
    ['unexpected query param', '?foo=bar'],
    ['client-supplied ownerId', `?ownerId=${OWNER_B_ID}`],
    ['client-supplied actorId', `?actorId=${OWNER_B_ID}`],
    ['client-supplied projectId', `?projectId=${PROJECT_ID}`],
  ])('should reject invalid query (%s) with 400 before querying', async (_label, qs) => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');
    const auditSpy = vi.spyOn(AuditLog, 'find');

    const response = await request(app)
      .get(`${basePath}${qs}`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('should return a sanitized 500 error when the database query fails unexpectedly', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(AuditLog, 'countDocuments').mockRejectedValue(
      new Error('mongodb://secret-host:27017 connection lost'),
    );
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .get(basePath)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
    expect(response.text).not.toContain('secret-host');
    expect(consoleSpy).toHaveBeenCalled();
  });
});
