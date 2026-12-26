import { z } from 'zod';

import AppError from '../utils/AppError.js';

export const DEFAULT_HISTORY_PAGE = 1;
export const DEFAULT_HISTORY_LIMIT = 20;
export const MAX_HISTORY_LIMIT = 100;

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;

function createPositiveIntQuerySchema(fieldName, { max } = {}) {
  return z
    .string(`${fieldName} must be a positive integer`)
    .regex(POSITIVE_INT_REGEX, `${fieldName} must be a positive integer`)
    .transform((value) => Number(value))
    .refine(
      (value) => Number.isSafeInteger(value) && value >= 1,
      `${fieldName} must be a positive integer`,
    )
    .refine(
      (value) => max === undefined || value <= max,
      `${fieldName} must not exceed ${max}`,
    );
}

export const historyQuerySchema = z
  .strictObject({
    page: createPositiveIntQuerySchema('page').optional(),
    limit: createPositiveIntQuerySchema('limit', { max: MAX_HISTORY_LIMIT }).optional(),
  })
  .transform((data) => ({
    page: data.page ?? DEFAULT_HISTORY_PAGE,
    limit: data.limit ?? DEFAULT_HISTORY_LIMIT,
  }))
  .refine(
    (data) => Number.isSafeInteger((data.page - 1) * data.limit),
    'Pagination offset exceeds safe integer range',
  );

function formatValidationError(error) {
  const messages = error.issues.map((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return `Unexpected query parameter(s): ${issue.keys.join(', ')}`;
    }

    return issue.message;
  });

  return messages.join('. ');
}

export function validateHistoryQuery(query) {
  const result = historyQuerySchema.safeParse(query ?? {});

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}
