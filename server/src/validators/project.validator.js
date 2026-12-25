import { z } from 'zod';

import AppError from '../utils/AppError.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const projectNameSchema = z
  .string('Project name is required')
  .trim()
  .min(1, 'Project name must be between 1 and 80 characters')
  .max(80, 'Project name must be between 1 and 80 characters');

const projectDescriptionSchema = z
  .string('Description must be a string')
  .trim()
  .max(500, 'Description must not exceed 500 characters');

export const createProjectSchema = z.strictObject({
  name: projectNameSchema,
  description: projectDescriptionSchema.optional(),
});

export const updateProjectSchema = z
  .strictObject({
    name: projectNameSchema.optional(),
    description: projectDescriptionSchema.optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined,
    'At least one field (name or description) must be provided',
  );

function formatValidationError(error) {
  const messages = error.issues.map((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return `Unexpected field(s): ${issue.keys.join(', ')}`;
    }

    return issue.message;
  });

  return messages.join('. ');
}

export function validateProjectId(id) {
  if (typeof id !== 'string' || !OBJECT_ID_REGEX.test(id)) {
    throw new AppError('Invalid project ID format', 400, 'VALIDATION_ERROR');
  }

  return id;
}

export function validateCreateProjectInput(payload) {
  const result = createProjectSchema.safeParse(payload);

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}

export function validateUpdateProjectInput(payload) {
  const result = updateProjectSchema.safeParse(payload);

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}
