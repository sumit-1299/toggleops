import {
  validateLoginInput,
  validateRegisterInput,
} from '../validators/auth.validator.js';
import { loginUser, registerUser } from '../services/auth.service.js';
import {
  AUTH_COOKIE_NAME,
  getAuthCookieClearOptions,
  getAuthCookieOptions,
  signAuthToken,
} from '../utils/jwt.js';

export async function register(req, res) {
  const input = validateRegisterInput(req.body);
  const user = await registerUser(input);

  return res.status(201).json({
    success: true,
    data: {
      user,
    },
  });
}

export async function login(req, res) {
  const input = validateLoginInput(req.body);
  const user = await loginUser(input);
  const token = signAuthToken(user.id);

  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());

  return res.status(200).json({
    success: true,
    data: {
      user,
    },
  });
}

export function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

/**
 * Clears the authentication cookie using matching cookie options.
 * Note: cookie-based logout alone does not revoke a previously copied JWT
 * before its expiration time (exp).
 */
export function logout(req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, getAuthCookieClearOptions());

  return res.status(200).json({
    success: true,
    data: {
      message: 'Logged out successfully',
    },
  });
}
