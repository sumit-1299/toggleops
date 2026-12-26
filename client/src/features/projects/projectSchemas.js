import { z } from 'zod';

export const PROJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
export const MIN_PROJECT_NAME_LENGTH = 1;
export const MAX_PROJECT_NAME_LENGTH = 80;
export const MAX_PROJECT_DESCRIPTION_LENGTH = 500;

export function isValidProjectId(id) {
  return typeof id === 'string' && PROJECT_ID_REGEX.test(id);
}

const projectNameField = z
  .string()
  .trim()
  .min(MIN_PROJECT_NAME_LENGTH, 'Project name must be between 1 and 80 characters')
  .max(MAX_PROJECT_NAME_LENGTH, 'Project name must be between 1 and 80 characters');

const projectDescriptionField = z
  .string()
  .trim()
  .max(MAX_PROJECT_DESCRIPTION_LENGTH, 'Description must not exceed 500 characters');

export const createProjectFormSchema = z.object({
  name: projectNameField,
  description: projectDescriptionField,
});

export const editProjectFormSchema = z.object({
  name: projectNameField,
  description: projectDescriptionField,
});

export const projectSchema = z.object({
  id: z.string().refine((value) => value.trim().length > 0, 'Invalid project id'),
  name: z.string().refine((value) => value.trim().length > 0, 'Invalid project name'),
  description: z.string(),
  ownerId: z.string().refine((value) => value.trim().length > 0, 'Invalid owner id'),
  createdAt: z
    .string()
    .refine(
      (value) => value.trim().length > 0 && !Number.isNaN(Date.parse(value)),
      'Invalid createdAt timestamp',
    ),
  updatedAt: z
    .string()
    .refine(
      (value) => value.trim().length > 0 && !Number.isNaN(Date.parse(value)),
      'Invalid updatedAt timestamp',
    ),
});

export const projectResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    project: projectSchema,
  }),
});

export const projectsListResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    projects: z.array(projectSchema),
  }),
});
