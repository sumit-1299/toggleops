import { z } from 'zod';

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_BYTES = 72;
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 80;

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value) {
  if (typeof value !== 'string') return 0;
  return utf8Encoder.encode(value).length;
}

export function isWithinPasswordByteLimit(value) {
  return getUtf8ByteLength(value) <= MAX_PASSWORD_BYTES;
}

const emailField = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .toLowerCase()
  .pipe(z.email('Please provide a valid email address'));

export const loginFormSchema = z.object({
  email: emailField,
  password: z
    .string()
    .min(1, 'Password is required')
    .refine(isWithinPasswordByteLimit, 'Password must not exceed 72 UTF-8 bytes'),
});

export const authUserSchema = z.object({
  id: z.string().refine((value) => value.trim().length > 0, 'Invalid user id'),
  name: z.string().refine((value) => value.trim().length > 0, 'Invalid user name'),
  email: z.email('Invalid user email'),
  createdAt: z
    .string()
    .refine(
      (value) => value.trim().length > 0 && !Number.isNaN(Date.parse(value)),
      'Invalid user timestamp',
    ),
});

export const authUserResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    user: authUserSchema,
  }),
});

export const registerFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(MIN_NAME_LENGTH, 'Name must be between 2 and 80 characters')
      .max(MAX_NAME_LENGTH, 'Name must be between 2 and 80 characters'),
    email: emailField,
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, 'Password must be at least 12 characters long')
      .refine(isWithinPasswordByteLimit, 'Password must not exceed 72 UTF-8 bytes'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
