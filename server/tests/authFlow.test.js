import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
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

const TEST_JWT_SECRET = 'test-only-jwt-secret-key-with-at-least-32-bytes!';
const USER_ID = '507f1f77bcf86cd799439011';
const CREATED_AT = new Date('2026-12-25T12:00:00.000Z');

let app;
let User;
let AUTH_COOKIE_NAME;
let JWT_ISSUER;
let JWT_AUDIENCE;
let JWT_ALGORITHM;
let signAuthToken;
let verifyAuthToken;
let getAuthCookieOptions;
let previousJwtSecret;
let previousJwtExpiresIn;

function mockLoginFindOne(userDoc) {
  const select = vi.fn().mockResolvedValue(userDoc);
  const findOneSpy = vi.spyOn(User, 'findOne').mockReturnValue({ select });
  return { findOneSpy, select };
}

function mockFindById(userDoc) {
  const lean = vi.fn().mockResolvedValue(userDoc);
  const select = vi.fn().mockReturnValue({ lean });
  const findByIdSpy = vi.spyOn(User, 'findById').mockReturnValue({ select });
  return { findByIdSpy, select, lean };
}

describe('Login, JWT Auth, Profile and Logout', () => {
  const userRecord = {
    _id: USER_ID,
    name: 'Ada Lovelace',
    email: 'ada.lovelace@example.com',
    passwordHash: '$2b$12$mockedhashedpasswordvalue',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };

  beforeAll(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    previousJwtExpiresIn = process.env.JWT_EXPIRES_IN;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.JWT_EXPIRES_IN = '1h';

    vi.resetModules();
    ({ default: app } = await import('../src/app.js'));
    ({ default: User } = await import('../src/models/User.js'));
    ({
      AUTH_COOKIE_NAME,
      JWT_ISSUER,
      JWT_AUDIENCE,
      JWT_ALGORITHM,
      signAuthToken,
      verifyAuthToken,
      getAuthCookieOptions,
    } = await import('../src/utils/jwt.js'));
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

  it('should sign and verify HS256 JWTs containing only non-sensitive claims', () => {
    const token = signAuthToken(USER_ID);
    const decoded = jwt.decode(token, { complete: true });

    expect(decoded.header.alg).toBe(JWT_ALGORITHM);
    expect(decoded.payload.sub).toBe(USER_ID);
    expect(decoded.payload.iss).toBe(JWT_ISSUER);
    expect(decoded.payload.aud).toBe(JWT_AUDIENCE);
    expect(decoded.payload.exp).toBeTypeOf('number');
    expect(decoded.payload.email).toBeUndefined();
    expect(decoded.payload.password).toBeUndefined();
    expect(decoded.payload.passwordHash).toBeUndefined();

    const verified = verifyAuthToken(token);
    expect(verified.sub).toBe(USER_ID);
  });

  it('should support full login -> profile -> logout flow via Supertest agent', async () => {
    const agent = request.agent(app);
    const { findOneSpy, select } = mockLoginFindOne(userRecord);
    const compareSpy = vi.spyOn(bcrypt, 'compare').mockResolvedValue(true);

    const loginResponse = await agent
      .post('/api/v1/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send({
        email: '  ADA.Lovelace@Example.COM  ',
        password: 'StrongPassword!123',
      });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.headers['access-control-allow-credentials']).toBe('true');
    expect(loginResponse.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(loginResponse.body).toEqual({
      success: true,
      data: {
        user: {
          id: USER_ID,
          name: 'Ada Lovelace',
          email: 'ada.lovelace@example.com',
          createdAt: CREATED_AT.toISOString(),
        },
      },
    });
    expect(loginResponse.text).not.toContain('StrongPassword!123');
    expect(loginResponse.text).not.toContain('passwordHash');
    expect(loginResponse.text).not.toContain('token');

    const setCookieHeader = loginResponse.headers['set-cookie']?.[0];
    expect(setCookieHeader).toBeDefined();
    expect(setCookieHeader).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    expect(setCookieHeader).toContain('Path=/');
    expect(setCookieHeader).toContain('Max-Age=3600');

    expect(findOneSpy).toHaveBeenCalledWith({ email: 'ada.lovelace@example.com' });
    expect(select).toHaveBeenCalledWith('+passwordHash');
    expect(compareSpy).toHaveBeenCalledWith(
      'StrongPassword!123',
      userRecord.passwordHash,
    );

    const { findByIdSpy, select: profileSelect } = mockFindById({
      _id: USER_ID,
      name: userRecord.name,
      email: userRecord.email,
      createdAt: CREATED_AT,
    });

    const profileResponse = await agent.get('/api/v1/auth/me');

    expect(profileResponse.status).toBe(200);
    expect(profileResponse.body).toEqual({
      success: true,
      data: {
        user: {
          id: USER_ID,
          name: 'Ada Lovelace',
          email: 'ada.lovelace@example.com',
          createdAt: CREATED_AT.toISOString(),
        },
      },
    });
    expect(profileResponse.text).not.toContain('passwordHash');
    expect(findByIdSpy).toHaveBeenCalledWith(USER_ID);
    expect(profileSelect).toHaveBeenCalledWith('_id name email createdAt');

    const logoutResponse = await agent
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:5173');

    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.body).toEqual({
      success: true,
      data: {
        message: 'Logged out successfully',
      },
    });

    const clearCookieHeader = logoutResponse.headers['set-cookie']?.[0];
    expect(clearCookieHeader).toBeDefined();
    expect(clearCookieHeader).toContain(`${AUTH_COOKIE_NAME}=;`);
    expect(clearCookieHeader).toContain('HttpOnly');
    expect(clearCookieHeader).toContain('SameSite=Lax');
    expect(clearCookieHeader).toContain('Path=/');

    const afterLogoutResponse = await agent.get('/api/v1/auth/me');
    expect(afterLogoutResponse.status).toBe(401);
    expect(afterLogoutResponse.body.error.code).toBe('UNAUTHORIZED');
  });

  it('should set Secure cookie attribute in production', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    vi.resetModules();

    try {
      const { getAuthCookieOptions: getProdCookieOptions } =
        await import('../src/utils/jwt.js');
      expect(getProdCookieOptions('1h')).toEqual({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: '/',
        maxAge: 3600000,
      });
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
      vi.resetModules();
    }

    expect(getAuthCookieOptions('1h').secure).toBe(false);
  });

  it('should return generic 401 INVALID_CREDENTIALS for wrong password and unknown email', async () => {
    mockLoginFindOne(userRecord);
    vi.spyOn(bcrypt, 'compare').mockResolvedValue(false);

    const wrongPasswordRes = await request(app).post('/api/v1/auth/login').send({
      email: 'ada.lovelace@example.com',
      password: 'WrongPassword!123',
    });

    mockLoginFindOne(null);
    const compareSpy = vi.spyOn(bcrypt, 'compare');
    compareSpy.mockClear();

    const unknownEmailRes = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword!123',
    });

    expect(wrongPasswordRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(wrongPasswordRes.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      },
    });
    expect(unknownEmailRes.body).toEqual(wrongPasswordRes.body);
    expect(compareSpy).not.toHaveBeenCalled();
  });

  it('should reject invalid login payloads and preserve untrimmed passwords', async () => {
    const findOneSpy = vi.spyOn(User, 'findOne');

    for (const payload of [
      {},
      { email: 'ada@example.com' },
      { password: 'StrongPassword!123' },
      { email: 'not-an-email', password: 'StrongPassword!123' },
      {
        email: 'ada@example.com',
        password: 'a'.repeat(73),
      },
      {
        email: 'ada@example.com',
        password: 'StrongPassword!123',
        extra: 'rejected',
      },
    ]) {
      const response = await request(app).post('/api/v1/auth/login').send(payload);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(findOneSpy).not.toHaveBeenCalled();

    const paddedPassword = '  pass  ';
    mockLoginFindOne(userRecord);
    const compareSpy = vi.spyOn(bcrypt, 'compare').mockResolvedValue(true);

    const paddedRes = await request(app).post('/api/v1/auth/login').send({
      email: 'ada.lovelace@example.com',
      password: paddedPassword,
    });

    expect(paddedRes.status).toBe(200);
    expect(compareSpy).toHaveBeenCalledWith(paddedPassword, userRecord.passwordHash);
  });

  it('should return 401 when authentication cookie is missing', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('should return 401 for malformed, wrong-secret and non-HS256 JWTs', async () => {
    const wrongSecretToken = jwt.sign(
      {},
      'different-secret-key-with-at-least-32-bytes!',
      {
        algorithm: 'HS256',
        subject: USER_ID,
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
      },
    );

    const wrongAlgToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS384',
      subject: USER_ID,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: '1h',
    });

    for (const token of ['not-a-jwt', wrongSecretToken, wrongAlgToken]) {
      const response = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=${token}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('should return 401 for expired JWTs', async () => {
    const expiredToken = jwt.sign({}, TEST_JWT_SECRET, {
      algorithm: 'HS256',
      subject: USER_ID,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: -10,
    });

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('should return 401 for incorrect JWT issuer or audience', async () => {
    const wrongIssuerToken = signAuthToken(USER_ID, { issuer: 'other-issuer' });
    const wrongAudienceToken = signAuthToken(USER_ID, { audience: 'other-audience' });

    for (const token of [wrongIssuerToken, wrongAudienceToken]) {
      const response = await request(app)
        .get('/api/v1/auth/me')
        .set('Cookie', `${AUTH_COOKIE_NAME}=${token}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('should return 401 when the authenticated user no longer exists', async () => {
    const token = signAuthToken(USER_ID);
    mockFindById(null);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=${token}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('should reject disallowed browser origins on state-changing requests', async () => {
    const badOriginLogout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.example.com');

    expect(badOriginLogout.status).toBe(403);
    expect(badOriginLogout.body.error.code).toBe('FORBIDDEN_ORIGIN');

    const badRefererLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Referer', 'https://evil.example.com/phish')
      .send({ email: 'ada@example.com', password: 'StrongPassword!123' });

    expect(badRefererLogin.status).toBe(403);
    expect(badRefererLogin.body.error.code).toBe('FORBIDDEN_ORIGIN');

    const crossSiteFetch = await request(app)
      .post('/api/v1/auth/logout')
      .set('Sec-Fetch-Site', 'cross-site');

    expect(crossSiteFetch.status).toBe(403);
    expect(crossSiteFetch.body.error.code).toBe('FORBIDDEN_ORIGIN');

    // Non-browser API clients without origin metadata headers remain allowed.
    const apiClientLogout = await request(app).post('/api/v1/auth/logout');
    expect(apiClientLogout.status).toBe(200);
  });
});
