import bcrypt from 'bcrypt';
import request from 'supertest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import app from '../src/app.js';
import User from '../src/models/User.js';
import { BCRYPT_SALT_ROUNDS } from '../src/services/auth.service.js';

function mockFindOne(resolvedValue) {
  const lean = vi.fn().mockResolvedValue(resolvedValue);
  const select = vi.fn().mockReturnValue({ lean });
  const findOneSpy = vi.spyOn(User, 'findOne').mockReturnValue({ select });
  return { findOneSpy, select, lean };
}

describe('User Registration API (POST /api/v1/auth/register)', () => {
  const createdAt = new Date('2026-12-25T12:00:00.000Z');
  const validPayload = {
    name: '  Ada Lovelace  ',
    email: '  Ada.Lovelace@Example.COM  ',
    password: 'StrongPassword!123',
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should define User schema safely without exposing passwordHash or roles', () => {
    const schema = User.schema;

    expect(schema.path('name').options.trim).toBe(true);
    expect(schema.path('email').options.trim).toBe(true);
    expect(schema.path('email').options.lowercase).toBe(true);
    expect(schema.path('email').options.unique).toBe(true);
    expect(schema.path('passwordHash').options.select).toBe(false);
    expect(schema.path('createdAt')).toBeDefined();
    expect(schema.path('updatedAt')).toBeDefined();
    expect(schema.path('role')).toBeUndefined();

    const doc = new User({
      name: '  Grace Hopper ',
      email: '  GRACE@Example.COM ',
      passwordHash: '$2b$12$fakehashvalue',
    });

    expect(doc.name).toBe('Grace Hopper');
    expect(doc.email).toBe('grace@example.com');
    expect(doc.toJSON().passwordHash).toBeUndefined();
    expect(doc.toObject().passwordHash).toBeUndefined();
  });

  it('should register a user with real bcrypt hashing (cost 12) and return public user fields only', async () => {
    const { findOneSpy, select } = mockFindOne(null);
    let persistedDoc = null;

    const createSpy = vi.spyOn(User, 'create').mockImplementation(async (data) => {
      persistedDoc = data;
      return {
        _id: '507f1f77bcf86cd799439011',
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        createdAt,
        updatedAt: createdAt,
      };
    });

    const response = await request(app).post('/api/v1/auth/register').send(validPayload);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      data: {
        user: {
          id: '507f1f77bcf86cd799439011',
          name: 'Ada Lovelace',
          email: 'ada.lovelace@example.com',
          createdAt: createdAt.toISOString(),
        },
      },
    });

    expect(findOneSpy).toHaveBeenCalledWith({ email: 'ada.lovelace@example.com' });
    expect(select).toHaveBeenCalledWith('_id');
    expect(createSpy).toHaveBeenCalledTimes(1);

    expect(persistedDoc).not.toHaveProperty('password');
    expect(persistedDoc.name).toBe('Ada Lovelace');
    expect(persistedDoc.email).toBe('ada.lovelace@example.com');
    expect(persistedDoc.passwordHash).not.toBe(validPayload.password);
    expect(bcrypt.getRounds(persistedDoc.passwordHash)).toBe(BCRYPT_SALT_ROUNDS);
    expect(await bcrypt.compare(validPayload.password, persistedDoc.passwordHash)).toBe(
      true,
    );

    expect(response.body.data.user).not.toHaveProperty('password');
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.body.data.user).not.toHaveProperty('updatedAt');
    expect(response.text).not.toContain(validPayload.password);
    expect(response.text).not.toContain(persistedDoc.passwordHash);
  });

  it('should not trim passwords before hashing', async () => {
    const paddedPassword = '  1234567890  ';
    mockFindOne(null);
    const hashSpy = vi.spyOn(bcrypt, 'hash').mockResolvedValue('$2b$12$mockedhash');
    vi.spyOn(User, 'create').mockImplementation(async (data) => ({
      _id: '507f1f77bcf86cd799439012',
      ...data,
      createdAt,
    }));

    const response = await request(app).post('/api/v1/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: paddedPassword,
    });

    expect(response.status).toBe(201);
    expect(hashSpy).toHaveBeenCalledWith(paddedPassword, 12);
    expect(response.text).not.toContain(paddedPassword);
    expect(response.text).not.toContain('$2b$12$mockedhash');
  });

  it('should reject missing required fields with HTTP 400 VALIDATION_ERROR', async () => {
    const createSpy = vi.spyOn(User, 'create');

    for (const payload of [
      {},
      { email: 'ada@example.com', password: 'StrongPassword!123' },
      { name: 'Ada', password: 'StrongPassword!123' },
      { name: 'Ada', email: 'ada@example.com' },
    ]) {
      const response = await request(app).post('/api/v1/auth/register').send(payload);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(typeof response.body.error.message).toBe('string');
      expect(response.text).not.toContain('StrongPassword!123');
    }

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject invalid email formats', async () => {
    const createSpy = vi.spyOn(User, 'create');

    for (const invalidEmail of ['not-an-email', 'ada@', 'ada name@example.com']) {
      const response = await request(app).post('/api/v1/auth/register').send({
        name: 'Ada Lovelace',
        email: invalidEmail,
        password: 'StrongPassword!123',
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.text).not.toContain('StrongPassword!123');
    }

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject empty, whitespace-only, too-short and too-long names', async () => {
    const createSpy = vi.spyOn(User, 'create');

    for (const invalidName of ['', '   ', 'A', 'A'.repeat(81)]) {
      const response = await request(app).post('/api/v1/auth/register').send({
        name: invalidName,
        email: 'ada@example.com',
        password: 'StrongPassword!123',
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject passwords shorter than 12 characters', async () => {
    const createSpy = vi.spyOn(User, 'create');
    const shortPassword = 'Short!12345';

    const response = await request(app).post('/api/v1/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: shortPassword,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toMatch(/12 characters/);
    expect(response.text).not.toContain(shortPassword);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject passwords exceeding 72 UTF-8 bytes including multi-byte characters', async () => {
    const createSpy = vi.spyOn(User, 'create');
    const asciiTooLong = 'a'.repeat(73);
    const emojiTooLong = '😀'.repeat(19); // 38 UTF-16 units, 76 UTF-8 bytes

    for (const password of [asciiTooLong, emojiTooLong]) {
      const response = await request(app).post('/api/v1/auth/register').send({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password,
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.message).toMatch(/72 UTF-8 bytes/);
      expect(response.text).not.toContain(password);
    }

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject unexpected fields including passwordHash, ownership and timestamps', async () => {
    const createSpy = vi.spyOn(User, 'create');

    for (const extraField of [
      { passwordHash: '$2b$12$injectedhash' },
      { ownerId: '507f1f77bcf86cd799439099' },
      { createdAt: '2020-01-01T00:00:00.000Z' },
      { updatedAt: '2020-01-01T00:00:00.000Z' },
      { role: 'admin' },
    ]) {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          password: 'StrongPassword!123',
          ...extraField,
        });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.text).not.toContain('$2b$12$injectedhash');
      expect(response.text).not.toContain('StrongPassword!123');
    }

    expect(createSpy).not.toHaveBeenCalled();
  });

  it('should reject duplicate normalized email registration with HTTP 409', async () => {
    const { findOneSpy } = mockFindOne({ _id: '507f1f77bcf86cd799439011' });
    const hashSpy = vi.spyOn(bcrypt, 'hash');
    const createSpy = vi.spyOn(User, 'create');

    const response = await request(app).post('/api/v1/auth/register').send(validPayload);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email already exists',
      },
    });
    expect(findOneSpy).toHaveBeenCalledWith({ email: 'ada.lovelace@example.com' });
    expect(hashSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
    expect(response.text).not.toContain(validPayload.password);
  });

  it('should map MongoDB duplicate-key race condition (11000) to HTTP 409', async () => {
    mockFindOne(null);
    vi.spyOn(bcrypt, 'hash').mockResolvedValue('$2b$12$mockedhash');
    const dupError = Object.assign(new Error('E11000 duplicate key error collection'), {
      code: 11000,
    });
    vi.spyOn(User, 'create').mockRejectedValue(dupError);

    const response = await request(app).post('/api/v1/auth/register').send(validPayload);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'An account with this email already exists',
      },
    });
    expect(response.text).not.toContain('E11000');
    expect(response.text).not.toContain('$2b$12$mockedhash');
    expect(response.text).not.toContain(validPayload.password);
  });

  it('should return sanitized HTTP 500 on unexpected database failure', async () => {
    mockFindOne(null);
    vi.spyOn(bcrypt, 'hash').mockResolvedValue('$2b$12$mockedhash');
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(User, 'create').mockRejectedValue(
      new Error('MongoServerError: secret-cluster.mongodb.net connection reset'),
    );

    try {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send(validPayload);

      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
      expect(response.text).not.toContain('secret-cluster.mongodb.net');
      expect(response.text).not.toContain('$2b$12$mockedhash');
      expect(response.text).not.toContain(validPayload.password);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Unexpected server error:', 'Error');
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
