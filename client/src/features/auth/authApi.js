import { apiClient } from '../../lib/apiClient.js';

export async function registerRequest({ name, email, password }, options = {}) {
  const response = await apiClient.post(
    '/auth/register',
    { name, email, password },
    options,
  );
  return response?.data?.user ?? null;
}

export async function loginRequest({ email, password }, options = {}) {
  const response = await apiClient.post('/auth/login', { email, password }, options);
  return response?.data?.user ?? null;
}

export async function getCurrentUserRequest(options = {}) {
  const response = await apiClient.get('/auth/me', options);
  return response?.data?.user ?? null;
}

export async function logoutRequest(options = {}) {
  return apiClient.post('/auth/logout', undefined, options);
}
