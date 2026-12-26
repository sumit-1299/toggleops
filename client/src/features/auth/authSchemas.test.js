import { getUtf8ByteLength, loginFormSchema, registerFormSchema } from './authSchemas.js';
import { getSafeReturnTo } from './authUtils.js';

describe('authSchemas', () => {
  it('calculates UTF-8 byte length accurately for multibyte characters', () => {
    expect(getUtf8ByteLength('abc')).toBe(3);
    expect(getUtf8ByteLength('é'.repeat(37))).toBe(74);
    expect(getUtf8ByteLength('🔐'.repeat(19))).toBe(76);
  });

  it('normalizes email without trimming passwords on login', () => {
    const parsed = loginFormSchema.parse({
      email: '  Ada@Example.COM  ',
      password: '  spaced password  ',
    });

    expect(parsed.email).toBe('ada@example.com');
    expect(parsed.password).toBe('  spaced password  ');
  });

  it('rejects missing or invalid login inputs and >72 byte passwords', () => {
    expect(loginFormSchema.safeParse({ email: '', password: '' }).success).toBe(false);
    expect(
      loginFormSchema.safeParse({ email: 'not-an-email', password: 'secret' }).success,
    ).toBe(false);
    expect(
      loginFormSchema.safeParse({
        email: 'ada@example.com',
        password: '🔐'.repeat(19),
      }).success,
    ).toBe(false);
  });

  it('enforces register name, min 12 char, 72 UTF-8 byte limit, and password match', () => {
    const validPassword = 'ValidPassword!123';
    const valid = registerFormSchema.safeParse({
      name: '  Ada Lovelace  ',
      email: '  ADA@Example.com ',
      password: validPassword,
      confirmPassword: validPassword,
    });
    expect(valid.success).toBe(true);
    expect(valid.data.name).toBe('Ada Lovelace');
    expect(valid.data.email).toBe('ada@example.com');

    expect(
      registerFormSchema.safeParse({
        name: 'A',
        email: 'ada@example.com',
        password: validPassword,
        confirmPassword: validPassword,
      }).success,
    ).toBe(false);

    expect(
      registerFormSchema.safeParse({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'short',
        confirmPassword: 'short',
      }).success,
    ).toBe(false);

    const tooManyBytes = 'é'.repeat(37); // 37 chars, 74 UTF-8 bytes
    expect(
      registerFormSchema.safeParse({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: tooManyBytes,
        confirmPassword: tooManyBytes,
      }).success,
    ).toBe(false);

    const mismatch = registerFormSchema.safeParse({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: validPassword,
      confirmPassword: 'DifferentPassword!123',
    });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error.issues[0].path).toEqual(['confirmPassword']);
  });
});

describe('getSafeReturnTo', () => {
  it('allows safe internal relative paths', () => {
    expect(getSafeReturnTo('/dashboard')).toBe('/dashboard');
    expect(getSafeReturnTo('/projects/123?env=staging#flags')).toBe(
      '/projects/123?env=staging#flags',
    );
  });

  it('rejects external, protocol-relative, backslash, and auth-page destinations', () => {
    expect(getSafeReturnTo('https://evil.example/steal')).toBe('/dashboard');
    expect(getSafeReturnTo('//evil.example')).toBe('/dashboard');
    expect(getSafeReturnTo('/\\evil.example')).toBe('/dashboard');
    expect(getSafeReturnTo('/login')).toBe('/dashboard');
    expect(getSafeReturnTo('/register')).toBe('/dashboard');
    expect(getSafeReturnTo(null)).toBe('/dashboard');
  });
});
