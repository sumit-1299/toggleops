import env from '../config/env.js';
import AppError from '../utils/AppError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractOrigin(urlString) {
  try {
    return new URL(urlString).origin;
  } catch {
    return null;
  }
}

export function verifyOrigin(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const originHeader = req.get('origin');
  if (originHeader !== undefined) {
    if (originHeader !== env.CLIENT_URL) {
      return next(new AppError('Request origin is not allowed', 403, 'FORBIDDEN_ORIGIN'));
    }
    return next();
  }

  const refererHeader = req.get('referer');
  if (refererHeader !== undefined) {
    const refererOrigin = extractOrigin(refererHeader);
    if (refererOrigin !== env.CLIENT_URL) {
      return next(new AppError('Request origin is not allowed', 403, 'FORBIDDEN_ORIGIN'));
    }
    return next();
  }

  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite !== undefined && fetchSite.toLowerCase() === 'cross-site') {
    return next(new AppError('Request origin is not allowed', 403, 'FORBIDDEN_ORIGIN'));
  }

  // Allow non-browser API clients that do not send browser origin metadata headers.
  return next();
}

export default verifyOrigin;
