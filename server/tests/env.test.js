import { describe, it, expect } from 'vitest';

import { parseDurationToMs, parseEnv } from '../src/config/env.js';

describe('Environment Configuration', () => {
  it('should accept valid environment configuration', () => {
    const config = parseEnv({
      PORT: '4000',
      NODE_ENV: 'production',
      CLIENT_URL: 'https://app.example.com',
    });

    expect(config).toEqual({
      PORT: 4000,
      NODE_ENV: 'production',
      CLIENT_URL: 'https://app.example.com',
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('should apply default values when variables are missing or empty', () => {
    expect(parseEnv({})).toEqual({
      PORT: 5000,
      NODE_ENV: 'development',
      CLIENT_URL: 'http://localhost:5173',
    });

    expect(
      parseEnv({
        PORT: '',
        NODE_ENV: '   ',
        CLIENT_URL: '',
      }),
    ).toEqual({
      PORT: 5000,
      NODE_ENV: 'development',
      CLIENT_URL: 'http://localhost:5173',
    });
  });

  it('should reject invalid non-numeric ports without leaking raw values', () => {
    expect(() => parseEnv({ PORT: 'secret-port' })).toThrow(/PORT:/);
    expect(() => parseEnv({ PORT: 'secret-port' })).not.toThrow(/secret-port/);
    expect(() => parseEnv({ PORT: '5000px' })).toThrow(/PORT:/);
  });

  it('should reject negative, zero, fractional and out-of-range ports', () => {
    for (const invalidPort of ['-1', '0', '5000.5', '65536', 5000.5, 0, -10, 70000]) {
      expect(() => parseEnv({ PORT: invalidPort })).toThrow(/PORT:/);
    }
  });

  it('should reject invalid NODE_ENV values without leaking raw values', () => {
    expect(() => parseEnv({ NODE_ENV: 'staging-secret' })).toThrow(/NODE_ENV:/);
    expect(() => parseEnv({ NODE_ENV: 'staging-secret' })).not.toThrow(/staging-secret/);
  });

  it('should reject invalid CLIENT_URL values without leaking raw values', () => {
    expect(() => parseEnv({ CLIENT_URL: 'not-a-valid-secret-url' })).toThrow(
      /CLIENT_URL:/,
    );
    expect(() => parseEnv({ CLIENT_URL: 'not-a-valid-secret-url' })).not.toThrow(
      /not-a-valid-secret-url/,
    );
    expect(() => parseEnv({ CLIENT_URL: 'ftp://example.com' })).toThrow(
      /http or https protocol/,
    );
  });

  it('should normalize CLIENT_URL trailing slashes and origin casing', () => {
    const config = parseEnv({ CLIENT_URL: 'HTTP://LOCALHOST:5173/' });

    expect(config.CLIENT_URL).toBe('http://localhost:5173');
  });

  it('should reject CLIENT_URL paths, credentials, query parameters and fragments', () => {
    expect(() => parseEnv({ CLIENT_URL: 'https://example.com/app' })).toThrow(
      /non-root path/,
    );
    expect(() =>
      parseEnv({ CLIENT_URL: 'https://user:supersecret@example.com' }),
    ).toThrow(/credentials/);
    expect(() =>
      parseEnv({ CLIENT_URL: 'https://user:supersecret@example.com' }),
    ).not.toThrow(/supersecret/);
    expect(() => parseEnv({ CLIENT_URL: 'https://example.com?token=secret' })).toThrow(
      /query parameters/,
    );
    expect(() => parseEnv({ CLIENT_URL: 'https://example.com?' })).toThrow(
      /query parameters/,
    );
    expect(() => parseEnv({ CLIENT_URL: 'https://example.com#section' })).toThrow(
      /fragments/,
    );
    expect(() => parseEnv({ CLIENT_URL: 'https://example.com#' })).toThrow(/fragments/);
  });

  it('should accept valid mongodb:// and mongodb+srv:// URIs', () => {
    const localConfig = parseEnv(
      {
        MONGODB_URI: '  mongodb://localhost:27017/toggleops  ',
      },
      { requireDatabase: true },
    );
    expect(localConfig.MONGODB_URI).toBe('mongodb://localhost:27017/toggleops');

    const atlasConfig = parseEnv(
      {
        MONGODB_URI:
          'mongodb+srv://demo-user:demo-pass@cluster.example.mongodb.net/toggleops?retryWrites=true&w=majority',
      },
      { requireDatabase: true },
    );
    expect(atlasConfig.MONGODB_URI).toBe(
      'mongodb+srv://demo-user:demo-pass@cluster.example.mongodb.net/toggleops?retryWrites=true&w=majority',
    );
  });

  it('should require MONGODB_URI when requireDatabase is true', () => {
    expect(() => parseEnv({}, { requireDatabase: true })).toThrow(/MONGODB_URI:/);
    expect(() => parseEnv({ MONGODB_URI: '' }, { requireDatabase: true })).toThrow(
      /MONGODB_URI is required/,
    );
    expect(() => parseEnv({ MONGODB_URI: '   ' }, { requireDatabase: true })).toThrow(
      /MONGODB_URI is required/,
    );
  });

  it('should reject invalid MONGODB_URI values without leaking credentials or URI', () => {
    const invalidUris = [
      'https://user:supersecret@example.com/db',
      'mongodb://',
      'mongodb+srv:///toggleops',
      'mongodb://user:supersecret@cluster host/db',
      'not-a-uri-supersecret',
    ];

    for (const uri of invalidUris) {
      expect(() => parseEnv({ MONGODB_URI: uri }, { requireDatabase: true })).toThrow(
        /MONGODB_URI must be a valid mongodb:\/\/ or mongodb\+srv:\/\/ connection URI/,
      );
      expect(() => parseEnv({ MONGODB_URI: uri }, { requireDatabase: true })).not.toThrow(
        /supersecret/,
      );
    }
  });

  it('should require a JWT_SECRET of at least 32 bytes when requireAuth is true', () => {
    const validSecret = 'a'.repeat(32);

    const config = parseEnv({ JWT_SECRET: validSecret }, { requireAuth: true });
    expect(config.JWT_SECRET).toBe(validSecret);
    expect(config.JWT_EXPIRES_IN).toBe('1h');

    expect(() => parseEnv({}, { requireAuth: true })).toThrow(/JWT_SECRET is required/);
    expect(() => parseEnv({ JWT_SECRET: '   ' }, { requireAuth: true })).toThrow(
      /JWT_SECRET is required/,
    );

    const shortSecret = 'too-short-secret-value';
    expect(() => parseEnv({ JWT_SECRET: shortSecret }, { requireAuth: true })).toThrow(
      /at least 32 bytes/,
    );
    expect(() =>
      parseEnv({ JWT_SECRET: shortSecret }, { requireAuth: true }),
    ).not.toThrow(/too-short-secret-value/);
  });

  it('should validate JWT_EXPIRES_IN and convert durations to milliseconds', () => {
    expect(parseEnv({ JWT_EXPIRES_IN: '30m' }).JWT_EXPIRES_IN).toBe('30m');
    expect(() => parseEnv({ JWT_EXPIRES_IN: 'never' })).toThrow(/JWT_EXPIRES_IN:/);
    expect(() => parseEnv({ JWT_EXPIRES_IN: '0h' })).toThrow(/JWT_EXPIRES_IN:/);

    expect(parseDurationToMs('1h')).toBe(3600000);
    expect(parseDurationToMs('15m')).toBe(900000);
    expect(parseDurationToMs('7d')).toBe(604800000);
    expect(() => parseDurationToMs('bad')).toThrow(/JWT_EXPIRES_IN/);
  });
});
