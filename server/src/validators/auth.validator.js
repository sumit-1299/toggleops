import { z } from 'zod';

import AppError from '../utils/AppError.js';

const MAX_PASSWORD_BYTES = 72;

const emailSchema = z
  .string('Email is required')
  .trim()
  .toLowerCase()
  .pipe(z.email('Please provide a valid email address'));

const passwordByteLimit = (value) =>
  Buffer.byteLength(value, 'utf8') <= MAX_PASSWORD_BYTES;

export const registerSchema = z.strictObject({
  name: z
    .string('Name is required')
    .trim()
    .min(2, 'Name must be between 2 and 80 characters')
    .max(80, 'Name must be between 2 and 80 characters'),
  email: emailSchema,
  password: z
    .string('Password is required')
    .min(12, 'Password must be at least 12 characters long')
    .refine(passwordByteLimit, 'Password must not exceed 72 UTF-8 bytes'),
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string('Password is required')
    .min(1, 'Password is required')
    .refine(passwordByteLimit, 'Password must not exceed 72 UTF-8 bytes'),
});

function formatValidationError(error) {
  const messages = error.issues.map((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return `Unexpected field(s): ${issue.keys.join(', ')}`;
    }

    return issue.message;
  });

  return messages.join('. ');
}

export function validateRegisterInput(payload) {
  const result = registerSchema.safeParse(payload);

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}

export function validateLoginInput(payload) {
  const result = loginSchema.safeParse(payload);

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}
