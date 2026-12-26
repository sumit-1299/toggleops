import { ApiError, apiClient } from '../../lib/apiClient.js';
import { authUserResponseSchema, authUserSchema } from './authSchemas.js';

const INVALID_AUTH_RESPONSE_MESSAGE =
  'Received an invalid authentication response from the server.';

export function createInvalidAuthResponseError() {
  return new ApiError(INVALID_AUTH_RESPONSE_MESSAGE, {
    status: null,
    code: 'INVALID_RESPONSE',
  });
}

export function assertAuthUser(user) {
  const result = authUserSchema.safeParse(user);
  if (!result.success) {
    throw createInvalidAuthResponseError();
  }
  return result.data;
}

export function parseAuthUserResponse(response) {
  const result = authUserResponseSchema.safeParse(response);
  if (!result.success) {
    throw createInvalidAuthResponseError();
  }
  return result.data.data.user;
}

export async function registerRequest({ name, email, password }, options = {}) {
  const response = await apiClient.post(
    '/auth/register',
    { name, email, password },
    options,
  );
  return parseAuthUserResponse(response);
}

export async function loginRequest({ email, password }, options = {}) {
  const response = await apiClient.post('/auth/login', { email, password }, options);
  return parseAuthUserResponse(response);
}

export async function getCurrentUserRequest(options = {}) {
  const response = await apiClient.get('/auth/me', options);
  return parseAuthUserResponse(response);
}

export async function logoutRequest(options = {}) {
  return apiClient.post('/auth/logout', undefined, options);
}
