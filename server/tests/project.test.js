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

const TEST_JWT_SECRET = 'test-only-project-jwt-secret-with-at-least-32-bytes!';
const OWNER_A_ID = '507f1f77bcf86cd799439011';
const OWNER_B_ID = '507f1f77bcf86cd799439022';
const PROJECT_ID = '607f1f77bcf86cd7994390aa';
const OTHER_PROJECT_ID = '607f1f77bcf86cd7994390bb';
const CREATED_AT = new Date('2026-12-25T12:00:00.000Z');
const UPDATED_AT = new Date('2026-12-25T12:05:00.000Z');

let app;
let User;
let Project;
let AUTH_COOKIE_NAME;
let signAuthToken;
let previousJwtSecret;
let previousJwtExpiresIn;

const ownerA = {
  _id: OWNER_A_ID,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: CREATED_AT,
};

const ownerB = {
  _id: OWNER_B_ID,
  name: 'Grace Hopper',
  email: 'grace@example.com',
  createdAt: CREATED_AT,
};

function authCookieFor(userId) {
  return `${AUTH_COOKIE_NAME}=${signAuthToken(userId)}`;
}

function mockAuthenticatedUser(userDoc = ownerA) {
  const lean = vi.fn().mockResolvedValue(userDoc);
  const select = vi.fn().mockReturnValue({ lean });
  return vi.spyOn(User, 'findById').mockReturnValue({ select });
}

function mockProjectFindOne(result) {
  const lean = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ lean });
  return vi.spyOn(Project, 'findOne').mockReturnValue({ select });
}

function mockProjectFindOneSequence(results) {
  const spy = vi.spyOn(Project, 'findOne');
  for (const result of results) {
    const lean = vi.fn().mockResolvedValue(result);
    const select = vi.fn().mockReturnValue({ lean });
    spy.mockReturnValueOnce({ select });
  }
  return spy;
}

function mockProjectFind(results) {
  const lean = vi.fn().mockResolvedValue(results);
  const sort = vi.fn().mockReturnValue({ lean });
  const select = vi.fn().mockReturnValue({ sort });
  const findSpy = vi.spyOn(Project, 'find').mockReturnValue({ select });
  return { findSpy, select, sort, lean };
}

function mockProjectFindOneAndUpdate(result) {
  const lean = vi.fn().mockResolvedValue(result);
  const select = vi.fn().mockReturnValue({ lean });
  return vi.spyOn(Project, 'findOneAndUpdate').mockReturnValue({ select });
}

describe('Project Management API (/api/v1/projects)', () => {
  const projectDoc = {
    _id: PROJECT_ID,
    name: 'SkillSwap API',
    normalizedName: 'skillswap api',
    description: 'Feature flags for SkillSwap',
    ownerId: OWNER_A_ID,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
  };

  beforeAll(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    previousJwtExpiresIn = process.env.JWT_EXPIRES_IN;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';

    vi.resetModules();
    ({ default: app } = await import('../src/app.js'));
    ({ default: User } = await import('../src/models/User.js'));
    ({ default: Project } = await import('../src/models/Project.js'));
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

  it('should define Project schema with compound unique index on (ownerId, normalizedName)', () => {
    const schema = Project.schema;

    expect(schema.path('name').options.required).toBe(true);
    expect(schema.path('name').options.trim).toBe(true);
    expect(schema.path('normalizedName').options.required).toBe(true);
    expect(schema.path('normalizedName').options.lowercase).toBe(true);
    expect(schema.path('ownerId').options.ref).toBe('User');
    expect(schema.path('ownerId').options.required).toBe(true);
    expect(schema.path('createdAt')).toBeDefined();
    expect(schema.path('updatedAt')).toBeDefined();

    const indexes = schema.indexes();
    expect(indexes).toContainEqual([{ ownerId: 1, normalizedName: 1 }, { unique: true }]);
  });

  it('should require authentication on all project endpoints', async () => {
    const responses = await Promise.all([
      request(app).post('/api/v1/projects').send({ name: 'Demo' }),
      request(app).get('/api/v1/projects'),
      request(app).get(`/api/v1/projects/${PROJECT_ID}`),
      request(app).patch(`/api/v1/projects/${PROJECT_ID}`).send({ name: 'Renamed' }),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('should create a project with preserved display name and derived normalizedName', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOne(null);
    let persisted = null;

    vi.spyOn(Project, 'create').mockImplementation(async (data) => {
      persisted = data;
      return {
        _id: PROJECT_ID,
        ...data,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      };
    });

    const response = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .set('Origin', 'http://localhost:5173')
      .send({
        name: '  SkillSwap API  ',
        description: '  Feature flags for SkillSwap  ',
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      data: {
        project: {
          id: PROJECT_ID,
          name: 'SkillSwap API',
          description: 'Feature flags for SkillSwap',
          ownerId: OWNER_A_ID,
          createdAt: CREATED_AT.toISOString(),
          updatedAt: CREATED_AT.toISOString(),
        },
      },
    });
    expect(response.body.data.project).not.toHaveProperty('normalizedName');
    expect(findOneSpy).toHaveBeenCalledWith({
      ownerId: OWNER_A_ID,
      normalizedName: 'skillswap api',
    });
    expect(persisted).toEqual({
      ownerId: OWNER_A_ID,
      name: 'SkillSwap API',
      normalizedName: 'skillswap api',
      description: 'Feature flags for SkillSwap',
    });
  });

  it('should allow different owners to create projects with identical names', async () => {
    const findSpy = mockProjectFindOneSequence([null, null]);
    const createSpy = vi
      .spyOn(Project, 'create')
      .mockImplementationOnce(async (data) => ({
        _id: PROJECT_ID,
        ...data,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      }))
      .mockImplementationOnce(async (data) => ({
        _id: OTHER_PROJECT_ID,
        ...data,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      }));

    mockAuthenticatedUser(ownerA);
    const resA = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'Shared Name' });

    mockAuthenticatedUser(ownerB);
    const resB = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_B_ID))
      .send({ name: '  shared name ' });

    expect(resA.status).toBe(201);
    expect(resB.status).toBe(201);
    expect(resA.body.data.project.ownerId).toBe(OWNER_A_ID);
    expect(resB.body.data.project.ownerId).toBe(OWNER_B_ID);
    expect(findSpy).toHaveBeenNthCalledWith(1, {
      ownerId: OWNER_A_ID,
      normalizedName: 'shared name',
    });
    expect(findSpy).toHaveBeenNthCalledWith(2, {
      ownerId: OWNER_B_ID,
      normalizedName: 'shared name',
    });
    expect(createSpy).toHaveBeenCalledTimes(2);
  });

  it('should list only projects owned by the authenticated user', async () => {
    mockAuthenticatedUser(ownerA);
    const { findSpy, sort } = mockProjectFind([projectDoc]);

    const response = await request(app)
      .get('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(findSpy).toHaveBeenCalledWith({ ownerId: OWNER_A_ID });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(response.body).toEqual({
      success: true,
      data: {
        projects: [
          {
            id: PROJECT_ID,
            name: 'SkillSwap API',
            description: 'Feature flags for SkillSwap',
            ownerId: OWNER_A_ID,
            createdAt: CREATED_AT.toISOString(),
            updatedAt: UPDATED_AT.toISOString(),
          },
        ],
      },
    });
  });

  it('should retrieve an owned project by ID', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOne(projectDoc);

    const response = await request(app)
      .get(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID));

    expect(response.status).toBe(200);
    expect(findOneSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_A_ID });
    expect(response.body.data.project.id).toBe(PROJECT_ID);
  });

  it('should return 404 for nonexistent or cross-user project access', async () => {
    mockAuthenticatedUser(ownerB);
    const findOneSpy = mockProjectFindOne(null);

    const getRes = await request(app)
      .get(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_B_ID));

    expect(getRes.status).toBe(404);
    expect(getRes.body).toEqual({
      success: false,
      error: {
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found',
      },
    });
    expect(findOneSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });

    mockProjectFindOne(null);
    const updateSpy = vi.spyOn(Project, 'findOneAndUpdate');
    const patchRes = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_B_ID))
      .send({ name: 'Hijacked' });

    expect(patchRes.status).toBe(404);
    expect(patchRes.body.error.code).toBe('PROJECT_NOT_FOUND');
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('should update project name (recomputing normalizedName) and description', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOneSequence([{ _id: PROJECT_ID }, null]);
    const updateSpy = mockProjectFindOneAndUpdate({
      ...projectDoc,
      name: 'Renamed App',
      normalizedName: 'renamed app',
      description: 'Updated description',
    });

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({
        name: '  Renamed App  ',
        description: '  Updated description  ',
      });

    expect(response.status).toBe(200);
    expect(findOneSpy).toHaveBeenNthCalledWith(1, {
      _id: PROJECT_ID,
      ownerId: OWNER_A_ID,
    });
    expect(findOneSpy).toHaveBeenNthCalledWith(2, {
      ownerId: OWNER_A_ID,
      normalizedName: 'renamed app',
      _id: { $ne: PROJECT_ID },
    });
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      {
        $set: {
          name: 'Renamed App',
          normalizedName: 'renamed app',
          description: 'Updated description',
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.body.data.project.name).toBe('Renamed App');
    expect(response.body.data.project.description).toBe('Updated description');
  });

  it('should return 409 for duplicate project creation and concurrent 11000 errors', async () => {
    mockAuthenticatedUser(ownerA);
    mockProjectFindOne({ _id: PROJECT_ID });
    const createSpy = vi.spyOn(Project, 'create');

    const dupRes = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'skillswap api' });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body).toEqual({
      success: false,
      error: {
        code: 'PROJECT_NAME_ALREADY_EXISTS',
        message: 'A project with this name already exists',
      },
    });
    expect(createSpy).not.toHaveBeenCalled();

    mockProjectFindOne(null);
    createSpy.mockRejectedValueOnce(
      Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }),
    );

    const raceRes = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'SkillSwap API' });

    expect(raceRes.status).toBe(409);
    expect(raceRes.body.error.code).toBe('PROJECT_NAME_ALREADY_EXISTS');
    expect(raceRes.text).not.toContain('E11000');
  });

  it('should return 409 for duplicate project rename and concurrent 11000 update errors', async () => {
    mockAuthenticatedUser(ownerA);
    mockProjectFindOneSequence([{ _id: PROJECT_ID }, { _id: OTHER_PROJECT_ID }]);
    const updateSpy = vi.spyOn(Project, 'findOneAndUpdate');

    const dupRenameRes = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'EXISTING PROJECT' });

    expect(dupRenameRes.status).toBe(409);
    expect(dupRenameRes.body.error.code).toBe('PROJECT_NAME_ALREADY_EXISTS');
    expect(updateSpy).not.toHaveBeenCalled();

    mockProjectFindOneSequence([{ _id: PROJECT_ID }, null]);
    updateSpy.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        lean: vi
          .fn()
          .mockRejectedValue(
            Object.assign(new Error('E11000 duplicate key error'), { code: 11000 }),
          ),
      }),
    });

    const raceRenameRes = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'Race Target' });

    expect(raceRenameRes.status).toBe(409);
    expect(raceRenameRes.body.error.code).toBe('PROJECT_NAME_ALREADY_EXISTS');
    expect(raceRenameRes.text).not.toContain('E11000');
  });

  it('should reject invalid ObjectIds before querying MongoDB', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = vi.spyOn(Project, 'findOne');

    for (const invalidId of ['not-an-id', '123456789012', 'zzzzzzzzzzzzzzzzzzzzzzzz']) {
      const getRes = await request(app)
        .get(`/api/v1/projects/${invalidId}`)
        .set('Cookie', authCookieFor(OWNER_A_ID));
      expect(getRes.status).toBe(400);
      expect(getRes.body.error.code).toBe('VALIDATION_ERROR');

      const patchRes = await request(app)
        .patch(`/api/v1/projects/${invalidId}`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ name: 'Valid Name' });
      expect(patchRes.status).toBe(400);
      expect(patchRes.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(findOneSpy).not.toHaveBeenCalled();
  });

  it('should reject empty names, empty PATCH bodies, unexpected fields and protected fields', async () => {
    mockAuthenticatedUser(ownerA);
    const createSpy = vi.spyOn(Project, 'create');
    const updateSpy = vi.spyOn(Project, 'findOneAndUpdate');

    const invalidCreatePayloads = [
      {},
      { name: '' },
      { name: '    ' },
      { name: 'Valid', extra: 'nope' },
      { name: 'Valid', ownerId: OWNER_B_ID },
      { name: 'Valid', normalizedName: 'spoofed' },
      { name: 'Valid', createdAt: '2020-01-01T00:00:00.000Z' },
      { name: 'Valid', updatedAt: '2020-01-01T00:00:00.000Z' },
    ];

    for (const payload of invalidCreatePayloads) {
      const res = await request(app)
        .post('/api/v1/projects')
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send(payload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const invalidPatchPayloads = [
      {},
      { name: '' },
      { name: '   ' },
      { description: 'ok', ownerId: OWNER_B_ID },
      { name: 'Renamed', normalizedName: 'spoofed' },
      { name: 'Renamed', createdAt: '2020-01-01T00:00:00.000Z' },
      { name: 'Renamed', updatedAt: '2020-01-01T00:00:00.000Z' },
      { unexpected: true },
    ];

    for (const payload of invalidPatchPayloads) {
      const res = await request(app)
        .patch(`/api/v1/projects/${PROJECT_ID}`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send(payload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(createSpy).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('should reject disallowed browser origins on project mutations', async () => {
    const postRes = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .set('Origin', 'https://evil.example.com')
      .send({ name: 'Demo' });

    expect(postRes.status).toBe(403);
    expect(postRes.body.error.code).toBe('FORBIDDEN_ORIGIN');

    const patchRes = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .set('Origin', 'https://evil.example.com')
      .send({ name: 'Demo' });

    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('should return sanitized HTTP 500 on unexpected database failure', async () => {
    mockAuthenticatedUser(ownerA);
    mockProjectFindOne(null);
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Project, 'create').mockRejectedValue(
      new Error('MongoServerError: secret-cluster.mongodb.net dropped'),
    );

    try {
      const response = await request(app)
        .post('/api/v1/projects')
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send({ name: 'SkillSwap API' });

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
      expect(response.text).not.toContain('secret-cluster.mongodb.net');
      expect(consoleErrorSpy).toHaveBeenCalledWith('Unexpected server error:', 'Error');
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('should return 404 when a project disappears between ownership check and update', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOneSequence([{ _id: PROJECT_ID }, null]);
    const updateSpy = mockProjectFindOneAndUpdate(null);

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'Renamed Before Delete' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found',
      },
    });
    expect(findOneSpy).toHaveBeenNthCalledWith(1, {
      _id: PROJECT_ID,
      ownerId: OWNER_A_ID,
    });
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      {
        $set: {
          name: 'Renamed Before Delete',
          normalizedName: 'renamed before delete',
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.text).not.toMatch(/mongo|mongoose|stack/i);
  });

  it('should perform description-only PATCH without duplicate-name lookup', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOne({ _id: PROJECT_ID });
    const updateSpy = mockProjectFindOneAndUpdate({
      ...projectDoc,
      description: 'Updated only description',
    });

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ description: '  Updated only description  ' });

    expect(response.status).toBe(200);
    expect(findOneSpy).toHaveBeenCalledTimes(1);
    expect(findOneSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_A_ID });
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      { $set: { description: 'Updated only description' } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.body.data.project.name).toBe('SkillSwap API');
    expect(response.body.data.project.description).toBe('Updated only description');
  });

  it('should perform name-only PATCH without overwriting description', async () => {
    mockAuthenticatedUser(ownerA);
    mockProjectFindOneSequence([{ _id: PROJECT_ID }, null]);
    const updateSpy = mockProjectFindOneAndUpdate({
      ...projectDoc,
      name: 'Only Renamed',
      normalizedName: 'only renamed',
    });

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: '  Only Renamed  ' });

    expect(response.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      {
        $set: {
          name: 'Only Renamed',
          normalizedName: 'only renamed',
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.body.data.project.name).toBe('Only Renamed');
    expect(response.body.data.project.description).toBe('Feature flags for SkillSwap');
  });

  it('should allow clearing description with an empty string on PATCH', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOne({ _id: PROJECT_ID });
    const updateSpy = mockProjectFindOneAndUpdate({
      ...projectDoc,
      description: '',
    });

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ description: '' });

    expect(response.status).toBe(200);
    expect(findOneSpy).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      { $set: { description: '' } },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.body.data.project.description).toBe('');
  });

  it('should return 404 before duplicate-name check on cross-user rename collision', async () => {
    mockAuthenticatedUser(ownerB);
    const findOneSpy = mockProjectFindOne(null);
    const updateSpy = vi.spyOn(Project, 'findOneAndUpdate');

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_B_ID))
      .send({ name: 'Grace Own Project' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found',
      },
    });
    expect(findOneSpy).toHaveBeenCalledTimes(1);
    expect(findOneSpy).toHaveBeenCalledWith({ _id: PROJECT_ID, ownerId: OWNER_B_ID });
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('should allow case-only rename of the same project without self-conflict', async () => {
    mockAuthenticatedUser(ownerA);
    const findOneSpy = mockProjectFindOneSequence([{ _id: PROJECT_ID }, null]);
    const updateSpy = mockProjectFindOneAndUpdate({
      ...projectDoc,
      name: 'SKILLSWAP API',
      normalizedName: 'skillswap api',
    });

    const response = await request(app)
      .patch(`/api/v1/projects/${PROJECT_ID}`)
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send({ name: 'SKILLSWAP API' });

    expect(response.status).toBe(200);
    expect(findOneSpy).toHaveBeenNthCalledWith(1, {
      _id: PROJECT_ID,
      ownerId: OWNER_A_ID,
    });
    expect(findOneSpy).toHaveBeenNthCalledWith(2, {
      ownerId: OWNER_A_ID,
      normalizedName: 'skillswap api',
      _id: { $ne: PROJECT_ID },
    });
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: PROJECT_ID, ownerId: OWNER_A_ID },
      {
        $set: {
          name: 'SKILLSWAP API',
          normalizedName: 'skillswap api',
        },
      },
      { returnDocument: 'after', runValidators: true },
    );
    expect(response.body.data.project.name).toBe('SKILLSWAP API');
  });

  it.each([
    ['80-character name', { name: 'A'.repeat(80) }],
    ['500-character description', { name: 'Valid Name', description: 'D'.repeat(500) }],
  ])('should accept boundary-valid %s on creation', async (_label, payload) => {
    mockAuthenticatedUser(ownerA);
    mockProjectFindOne(null);
    vi.spyOn(Project, 'create').mockImplementation(async (data) => ({
      _id: PROJECT_ID,
      ...data,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    }));

    const response = await request(app)
      .post('/api/v1/projects')
      .set('Cookie', authCookieFor(OWNER_A_ID))
      .send(payload);

    expect(response.status).toBe(201);
    expect(response.body.data.project.name).toBe(payload.name);
    expect(response.body.data.project.description).toBe(payload.description ?? '');
  });

  it.each([
    ['81-character name', { name: 'A'.repeat(81) }],
    ['501-character description', { name: 'Valid', description: 'D'.repeat(501) }],
    ['numeric name', { name: 123 }],
    ['boolean name', { name: true }],
    ['array name', { name: ['Demo'] }],
    ['object name', { name: { value: 'Demo' } }],
    ['null name', { name: null }],
    ['numeric description', { name: 'Valid', description: 456 }],
    ['boolean description', { name: 'Valid', description: false }],
    ['array description', { name: 'Valid', description: ['Text'] }],
    ['object description', { name: 'Valid', description: { text: 'Text' } }],
    ['null description', { name: 'Valid', description: null }],
    ['whitespace-only name', { name: '   \t\n  ' }],
  ])(
    'should reject invalid create payload (%s) without querying the database',
    async (_label, payload) => {
      mockAuthenticatedUser(ownerA);
      const findOneSpy = vi.spyOn(Project, 'findOne');
      const createSpy = vi.spyOn(Project, 'create');

      const response = await request(app)
        .post('/api/v1/projects')
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(findOneSpy).not.toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['81-character name', { name: 'A'.repeat(81) }],
    ['501-character description', { description: 'D'.repeat(501) }],
    ['non-string name', { name: 123 }],
    ['non-string description', { description: 456 }],
    ['null name', { name: null }],
    ['null description', { description: null }],
    ['whitespace-only name', { name: '   \t\n  ' }],
  ])(
    'should reject invalid PATCH payload (%s) without querying the database',
    async (_label, payload) => {
      mockAuthenticatedUser(ownerA);
      const findOneSpy = vi.spyOn(Project, 'findOne');
      const updateSpy = vi.spyOn(Project, 'findOneAndUpdate');

      const response = await request(app)
        .patch(`/api/v1/projects/${PROJECT_ID}`)
        .set('Cookie', authCookieFor(OWNER_A_ID))
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(findOneSpy).not.toHaveBeenCalled();
      expect(updateSpy).not.toHaveBeenCalled();
    },
  );
});
