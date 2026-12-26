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

const TEST_JWT_SECRET = 'test-only-dashboard-route-secret-at-least-32-bytes!';
const OWNER_A_ID = '507f1f77bcf86cd799439011';
const OWNER_B_ID = '507f1f77bcf86cd799439022';
const PROJECT_ID = '607f1f77bcf86cd7994390aa';
const NOW = new Date('2026-12-25T12:00:00.000Z');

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

function makeAuditDoc(index) {
  return {
    _id: `807f1f77bcf86cd79943900${index}`,
    projectId: PROJECT_ID,
    actorId: {
      _id: OWNER_A_ID,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      passwordHash: '$2b$12$hidden',
    },
    key: `flag_${index}`,
    action: 'updated',
    environments: ['staging'],
    before: {
      key: `flag_${index}`,
      kind: 'feature_flag',
      type: 'boolean',
      description: '',
      values: { development: false, staging: false, production: false },
    },
    after: {
      key: `flag_${index}`,
      kind: 'feature_flag',
      type: 'boolean',
      description: '',
      values: { development: false, staging: true, production: false },
    },
    createdAt: new Date(`2026-12-25T12:0${index}:00.000Z`),
  };
}

describe('Dashboard Overview API (GET /api/v1/projects/:projectId/dashboard)', () => {
  const basePath = `/api/v1/projects/${PROJECT_ID}/dashboard`;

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

  it('should return 401 for unauthenticated requests', async () => {
    const projectSpy = vi.spyOn(Project, 'findOne');
    const aggregateSpy = vi.spyOn(Setting, 'aggregate');

    const response = await request(app).get(`${basePath}?environment=staging`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(aggregateSpy).not.toHaveBeenCalled();
  });

  it('should return 400 for invalid project IDs before querying', async () => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');

    const response = await request(app)
      .get('/api/v1/projects/invalid-id/dashboard?environment=staging')
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(projectSpy).not.toHaveBeenCalled();
  });

  it('should return 404 for inaccessible or missing projects and skip downstream queries', async () => {
    mockAuthenticatedUser(ownerB);
    const projectSpy = vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain(null));
    const countSpy = vi.spyOn(Project, 'countDocuments');
    const aggregateSpy = vi.spyOn(Setting, 'aggregate');
    const auditSpy = vi.spyOn(AuditLog, 'find');

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_B_ID));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(projectSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });
    expect(countSpy).not.toHaveBeenCalled();
    expect(aggregateSpy).not.toHaveBeenCalled();
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('should return owner-scoped project count, flag counts excluding boolean configs, configuration count, and 5 recent changes', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    const projectCountSpy = vi.spyOn(Project, 'countDocuments').mockResolvedValue(3);
    const aggregateSpy = vi.spyOn(Setting, 'aggregate').mockResolvedValue([
      { _id: 'feature_flag', total: 5, enabled: 2, disabled: 3 },
      { _id: 'configuration', total: 4, enabled: 0, disabled: 0 },
    ]);
    const recentDocs = [5, 4, 3, 2, 1].map(makeAuditDoc);
    const auditChain = mockQueryChain(recentDocs);
    const auditSpy = vi.spyOn(AuditLog, 'find').mockReturnValue(auditChain);

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(projectCountSpy).toHaveBeenCalledWith({ ownerId: OWNER_A_ID });

    const pipeline = aggregateSpy.mock.calls[0][0];
    expect(pipeline[0]).toEqual({
      $match: { projectId: new mongoose.Types.ObjectId(PROJECT_ID) },
    });
    expect(pipeline[1].$group._id).toBe('$kind');
    expect(pipeline[1].$group.enabled.$sum.$cond[0].$and).toEqual([
      { $eq: ['$kind', 'feature_flag'] },
      { $eq: ['$values.staging', true] },
    ]);
    expect(pipeline[1].$group.disabled.$sum.$cond[0].$and).toEqual([
      { $eq: ['$kind', 'feature_flag'] },
      { $eq: ['$values.staging', false] },
    ]);

    expect(auditSpy).toHaveBeenCalledWith({ projectId: PROJECT_ID });
    expect(auditChain.populate).toHaveBeenCalledWith('actorId', '_id name email');
    expect(auditChain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(auditChain.skip).not.toHaveBeenCalled();
    expect(auditChain.limit).toHaveBeenCalledWith(5);

    expect(response.body.success).toBe(true);
    expect(response.body.data.environment).toBe('staging');
    expect(response.body.data.projectCount).toBe(3);
    expect(response.body.data.counts).toEqual({
      featureFlags: {
        total: 5,
        enabled: 2,
        disabled: 3,
      },
      configurations: {
        total: 4,
      },
    });
    expect(
      response.body.data.counts.featureFlags.enabled +
        response.body.data.counts.featureFlags.disabled,
    ).toBe(response.body.data.counts.featureFlags.total);
    expect(response.body.data.recentChanges).toHaveLength(5);
    expect(response.body.data.recentChanges[0].actor).toEqual({
      id: OWNER_A_ID,
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
    expect(response.text).not.toContain('passwordHash');
  });

  it.each(['development', 'staging', 'production'])(
    'should scope aggregation flag state checks to the requested environment (%s)',
    async (environment) => {
      mockAuthenticatedUser(ownerA);
      vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
      vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
      const aggregateSpy = vi.spyOn(Setting, 'aggregate').mockResolvedValue([
        { _id: 'feature_flag', total: 2, enabled: 1, disabled: 1 },
        { _id: 'configuration', total: 1, enabled: 0, disabled: 0 },
      ]);
      vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));

      const response = await request(app)
        .get(`${basePath}?environment=${environment}`)
        .set('Cookie', authCookieFor(OWNER_A_ID));

      expect(response.status).toBe(200);
      expect(response.body.data.environment).toBe(environment);

      const pipeline = aggregateSpy.mock.calls[0][0];
      expect(pipeline[1].$group.enabled.$sum.$cond[0].$and[1]).toEqual({
        $eq: [`$values.${environment}`, true],
      });
      expect(pipeline[1].$group.disabled.$sum.$cond[0].$and[1]).toEqual({
        $eq: [`$values.${environment}`, false],
      });
    },
  );

  it('should return zero counts and empty recentChanges for an empty project', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(1);
    vi.spyOn(Setting, 'aggregate').mockResolvedValue([]);
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));

    const response = await request(app)
      .get(`${basePath}?environment=production`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: {
        environment: 'production',
        projectCount: 1,
        counts: {
          featureFlags: {
            total: 0,
            enabled: 0,
            disabled: 0,
          },
          configurations: {
            total: 0,
          },
        },
        recentChanges: [],
      },
    });
  });

  it('should keep flag counts at zero when a project contains only configuration settings', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(2);
    vi.spyOn(Setting, 'aggregate').mockResolvedValue([
      { _id: 'configuration', total: 2, enabled: 0, disabled: 0 },
    ]);
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));

    const response = await request(app)
      .get(`${basePath}?environment=development`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(response.body.data.counts).toEqual({
      featureFlags: {
        total: 0,
        enabled: 0,
        disabled: 0,
      },
      configurations: {
        total: 2,
      },
    });
  });

  it.each([
    ['missing environment', ''],
    ['empty environment', '?environment='],
    ['unknown environment', '?environment=qa'],
    ['repeated environment', '?environment=staging&environment=production'],
    ['nested operator param', '?environment[$ne]=staging'],
    ['unexpected query param', '?environment=staging&extra=1'],
    ['client-supplied ownerId', `?environment=staging&ownerId=${OWNER_B_ID}`],
    ['client-supplied actorId', `?environment=staging&actorId=${OWNER_B_ID}`],
  ])('should reject invalid query (%s) with 400 before querying', async (_label, qs) => {
    mockAuthenticatedUser(ownerA);
    const projectSpy = vi.spyOn(Project, 'findOne');
    const aggregateSpy = vi.spyOn(Setting, 'aggregate');

    const response = await request(app)
      .get(`${basePath}${qs}`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(projectSpy).not.toHaveBeenCalled();
    expect(aggregateSpy).not.toHaveBeenCalled();
  });

  it('should return a sanitized 500 error on unexpected database failure', async () => {
    mockAuthenticatedUser(ownerA);
    vi.spyOn(Project, 'findOne').mockReturnValue(mockQueryChain({ _id: PROJECT_ID }));
    vi.spyOn(Project, 'countDocuments').mockResolvedValue(2);
    vi.spyOn(Setting, 'aggregate').mockRejectedValue(
      new Error('internal aggregation failure details'),
    );
    vi.spyOn(AuditLog, 'find').mockReturnValue(mockQueryChain([]));
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await request(app)
      .get(`${basePath}?environment=staging`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
    expect(response.text).not.toContain('internal aggregation failure details');
    expect(consoleSpy).toHaveBeenCalled();
  });
});
