import { z } from 'zod';

import {
  ENVIRONMENTS,
  SETTING_KEY_REGEX,
  SETTING_KINDS,
  SETTING_TYPES,
  isValueValidForType,
} from '../models/Setting.js';
import AppError from '../utils/AppError.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const SETTING_STATES = ['enabled', 'disabled'];
const MAX_SEARCH_LENGTH = 64;

const keySchema = z
  .string('Setting key is required')
  .regex(
    SETTING_KEY_REGEX,
    'Key must start with a lowercase letter and contain only lowercase letters, digits or underscores (max 64 characters)',
  );

const descriptionSchema = z
  .string('Description must be a string')
  .trim()
  .max(500, 'Description must not exceed 500 characters');

export const environmentSchema = z.enum(
  ENVIRONMENTS,
  'Environment must be development, staging or production',
);

const typedValueSchema = z.union(
  [z.boolean(), z.string(), z.number().finite('Number values must be finite')],
  'Value must be a boolean, string or finite number',
);

const confirmProductionSchema = z.literal(true, {
  error: 'confirmProduction must be explicitly set to boolean true',
});

export const createFeatureFlagSchema = z.strictObject({
  key: keySchema,
  description: descriptionSchema.optional(),
  confirmProduction: confirmProductionSchema,
});

const configurationShape = {
  key: keySchema,
  type: z.enum(SETTING_TYPES, 'Type must be string, number or boolean'),
  description: descriptionSchema.optional(),
  values: z.strictObject({
    development: typedValueSchema,
    staging: typedValueSchema,
    production: typedValueSchema,
  }),
  confirmProduction: confirmProductionSchema,
};

function refineConfigurationValueTypes(data, ctx) {
  for (const env of ENVIRONMENTS) {
    if (!isValueValidForType(data.values[env], data.type)) {
      ctx.addIssue({
        code: 'custom',
        path: ['values', env],
        message: `Value for ${env} must be a valid ${data.type}`,
      });
    }
  }
}

export const createConfigurationSettingSchema = z
  .strictObject(configurationShape)
  .superRefine(refineConfigurationValueTypes);

export const createSettingSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('feature_flag'),
      key: keySchema,
      description: descriptionSchema.optional(),
      confirmProduction: confirmProductionSchema,
    }),
    z.strictObject({
      kind: z.literal('configuration'),
      ...configurationShape,
    }),
  ])
  .superRefine((data, ctx) => {
    if (data.kind === 'configuration') {
      refineConfigurationValueTypes(data, ctx);
    }
  });

export const updateSettingValueSchema = z
  .strictObject({
    environment: environmentSchema,
    value: typedValueSchema,
    confirmProduction: z.boolean('confirmProduction must be a boolean').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.environment === 'production' && data.confirmProduction !== true) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmProduction'],
        message:
          'confirmProduction must be explicitly set to boolean true for production updates',
      });
    }
  });

export const updateSettingDescriptionSchema = z.strictObject({
  description: descriptionSchema,
});

export const deleteSettingSchema = z.strictObject({
  confirmProduction: confirmProductionSchema,
});

export const listSettingsQuerySchema = z
  .strictObject({
    search: z
      .string('Search must be a string')
      .trim()
      .max(MAX_SEARCH_LENGTH, 'Search must not exceed 64 characters')
      .optional(),
    kind: z.enum(SETTING_KINDS, 'Kind must be feature_flag or configuration').optional(),
    environment: environmentSchema.optional(),
    state: z.enum(SETTING_STATES, 'State must be enabled or disabled').optional(),
  })
  .superRefine((data, ctx) => {
    if (data.state !== undefined && data.environment === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['environment'],
        message: 'Environment is required when filtering by state',
      });
    }

    if (data.state !== undefined && data.kind === 'configuration') {
      ctx.addIssue({
        code: 'custom',
        path: ['kind'],
        message: 'State filtering is only supported for feature flags',
      });
    }
  });

function formatValidationError(error) {
  const messages = error.issues.map((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return `Unexpected field(s): ${issue.keys.join(', ')}`;
    }

    if (issue.code === 'invalid_union' && issue.path.includes('kind')) {
      return 'Kind must be feature_flag or configuration';
    }

    return issue.message;
  });

  return messages.join('. ');
}

function parseOrThrow(schema, payload) {
  const result = schema.safeParse(payload);

  if (!result.success) {
    throw new AppError(formatValidationError(result.error), 400, 'VALIDATION_ERROR');
  }

  return result.data;
}

export function validateProjectId(projectId) {
  if (typeof projectId !== 'string' || !OBJECT_ID_REGEX.test(projectId)) {
    throw new AppError('Invalid project ID format', 400, 'VALIDATION_ERROR');
  }

  return projectId;
}

export function validateSettingKey(key) {
  return parseOrThrow(keySchema, key);
}

export function validateEnvironment(environment) {
  return parseOrThrow(environmentSchema, environment);
}

export function validateValueForType(value, type, label = 'value') {
  if (!isValueValidForType(value, type)) {
    throw new AppError(`${label} must be a valid ${type}`, 400, 'VALIDATION_ERROR');
  }

  return value;
}

export function validateCreateSettingInput(payload) {
  return parseOrThrow(createSettingSchema, payload);
}

export function validateCreateFeatureFlagInput(payload) {
  return parseOrThrow(createFeatureFlagSchema, payload);
}

export function validateCreateConfigurationInput(payload) {
  return parseOrThrow(createConfigurationSettingSchema, payload);
}

export function validateUpdateSettingValueInput(payload) {
  return parseOrThrow(updateSettingValueSchema, payload);
}

export function validateUpdateSettingDescriptionInput(payload) {
  return parseOrThrow(updateSettingDescriptionSchema, payload);
}

export function validateDeleteSettingInput(payload) {
  return parseOrThrow(deleteSettingSchema, payload);
}

export function validateListSettingsQuery(query) {
  return parseOrThrow(listSettingsQuerySchema, query ?? {});
}
