import jwt from 'jsonwebtoken';

import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/jwt.js';
import { getUserById } from '../services/auth.service.js';
import AppError from '../utils/AppError.js';

const JWT_ERROR_NAMES = new Set([
  'JsonWebTokenError',
  'TokenExpiredError',
  'NotBeforeError',
]);

export async function authenticate(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (typeof token !== 'string' || token.trim() === '') {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  let payload;

  try {
    payload = verifyAuthToken(token);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || JWT_ERROR_NAMES.has(error?.name)) {
      return next(
        new AppError('Invalid or expired authentication token', 401, 'UNAUTHORIZED'),
      );
    }

    return next(error);
  }

  const user = await getUserById(payload.sub);

  if (!user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  req.user = user;
  return next();
}

export default authenticate;
