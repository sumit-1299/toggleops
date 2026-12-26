import { z } from 'zod';

import { environmentSchema } from './setting.validator.js';
import AppError from '../utils/AppError.js';

export const dashboardQuerySchema = z.strictObject({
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

export function validateDashboardQuery(query) {
  const result = dashboardQuerySchema.safeParse(query ?? {});

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}
