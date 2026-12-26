import { ApiError } from '../../lib/apiClient.js';
import { getCurrentUserRequest, loginRequest, registerRequest } from './authApi.js';

const VALID_USER = {
  id: '507f1f77bcf86cd799439011',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-12-25T12:00:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const MALFORMED_PAYLOADS = [
  { label: 'null body', body: null },
  { label: 'empty object', body: {} },
  { label: 'missing data', body: { success: true } },
  { label: 'missing user', body: { success: true, data: {} } },
  { label: 'null user', body: { success: true, data: { user: null } } },
  {
    label: 'success false envelope',
    body: { success: false, data: { user: VALID_USER } },
  },
  {
    label: 'missing email',
    body: {
      success: true,
      data: {
        user: {
          id: VALID_USER.id,
          name: VALID_USER.name,
          createdAt: VALID_USER.createdAt,
        },
      },
    },
  },
  {
    label: 'blank id',
    body: { success: true, data: { user: { ...VALID_USER, id: '   ' } } },
  },
  {
    label: 'invalid email',
    body: { success: true, data: { user: { ...VALID_USER, email: 'not-an-email' } } },
  },
  {
    label: 'invalid createdAt',
    body: { success: true, data: { user: { ...VALID_USER, createdAt: 'not-a-date' } } },
  },
];

describe('authApi response validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns validated user objects for valid register, login, and me responses', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: VALID_USER } }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: VALID_USER } }, 200),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: VALID_USER } }, 200),
      );

    await expect(
      registerRequest({
        name: VALID_USER.name,
        email: VALID_USER.email,
        password: 'ExampleStrongPassword!123',
      }),
    ).resolves.toEqual(VALID_USER);

    await expect(
      loginRequest({
        email: VALID_USER.email,
        password: 'ExampleStrongPassword!123',
      }),
    ).resolves.toEqual(VALID_USER);

    await expect(getCurrentUserRequest()).resolves.toEqual(VALID_USER);
  });

  it.each(MALFORMED_PAYLOADS)(
    'rejects malformed successful /auth/me response: $label',
    async ({ body }) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 200));

      try {
        await getCurrentUserRequest();
        expect.fail('Expected ApiError to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect(error.code).toBe('INVALID_RESPONSE');
      }
    },
  );

  it.each(MALFORMED_PAYLOADS)(
    'rejects malformed successful /auth/login response: $label',
    async ({ body }) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 200));

      await expect(
        loginRequest({
          email: VALID_USER.email,
          password: 'ExampleStrongPassword!123',
        }),
      ).rejects.toMatchObject({
        name: 'ApiError',
        code: 'INVALID_RESPONSE',
      });
    },
  );

  it.each(MALFORMED_PAYLOADS)(
    'rejects malformed successful /auth/register response: $label',
    async ({ body }) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(body, 201));

      await expect(
        registerRequest({
          name: VALID_USER.name,
          email: VALID_USER.email,
          password: 'ExampleStrongPassword!123',
        }),
      ).rejects.toMatchObject({
        name: 'ApiError',
        code: 'INVALID_RESPONSE',
      });
    },
  );
});
