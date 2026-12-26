import { z } from 'zod';

import { environmentSchema } from './setting.validator.js';
import AppError from '../utils/AppError.js';

export const configQuerySchema = z.strictObject({
  environment: environmentSchema,
});

function formatValidationError(error) {
  const messages = error.issues.map((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return `Unexpected query parameter(s): ${issue.keys.join(', ')}`;
    }

    return issue.message;
  });

  return messages.join('. ');
}

export function validateConfigQuery(query) {
  const result = configQuerySchema.safeParse(query ?? {});

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}
