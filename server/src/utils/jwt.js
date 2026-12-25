import jwt from 'jsonwebtoken';

import env, {
  DEFAULT_JWT_EXPIRES_IN,
  MIN_JWT_SECRET_BYTES,
  parseDurationToMs,
} from '../config/env.js';

export const AUTH_COOKIE_NAME = 'toggleops_auth';
export const JWT_ALGORITHM = 'HS256';
export const JWT_ISSUER = 'toggleops-api';
export const JWT_AUDIENCE = 'toggleops-client';

function resolveSecret(secretOverride) {
  const secret = secretOverride ?? env.JWT_SECRET;

  if (
    typeof secret !== 'string' ||
    secret.trim() === '' ||
    Buffer.byteLength(secret, 'utf8') < MIN_JWT_SECRET_BYTES
  ) {
    throw new Error('JWT_SECRET is not configured');
  }

  return secret;
}

export function getAuthCookieClearOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  };
}

export function getAuthCookieOptions(
  expiresIn = env.JWT_EXPIRES_IN ?? DEFAULT_JWT_EXPIRES_IN,
) {
  return {
    ...getAuthCookieClearOptions(),
    maxAge: parseDurationToMs(expiresIn),
  };
}

export function signAuthToken(userId, options = {}) {
  const secret = resolveSecret(options.secret);
  const expiresIn = options.expiresIn ?? env.JWT_EXPIRES_IN ?? DEFAULT_JWT_EXPIRES_IN;

  return jwt.sign({}, secret, {
    algorithm: JWT_ALGORITHM,
    subject: String(userId),
    issuer: options.issuer ?? JWT_ISSUER,
    audience: options.audience ?? JWT_AUDIENCE,
    expiresIn,
  });
}

export function verifyAuthToken(token, options = {}) {
  const secret = resolveSecret(options.secret);

  const payload = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
    issuer: options.issuer ?? JWT_ISSUER,
    audience: options.audience ?? JWT_AUDIENCE,
    ignoreExpiration: false,
  });

  if (
    typeof payload !== 'object' ||
    payload === null ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0
  ) {
    throw new jwt.JsonWebTokenError('Invalid token subject');
  }

  return payload;
}
