import { z } from 'zod';
import { environmentSchema } from '../dashboard/dashboardSchemas.js';

export const SETTING_KEY_REGEX = /^[a-z][a-z0-9_]{0,63}$/;
export const SETTING_KINDS = Object.freeze(['feature_flag', 'configuration']);
export const SETTING_TYPES = Object.freeze(['boolean', 'number', 'string']);
export const SETTING_STATES = Object.freeze(['enabled', 'disabled']);
export const MAX_SETTING_SEARCH_LENGTH = 64;

export function isValidSettingKey(key) {
  return typeof key === 'string' && SETTING_KEY_REGEX.test(key);
}

const STRICT_NUMBER_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function parseFiniteNumberInput(rawValue) {
  if (typeof rawValue !== 'string') {
    return { valid: false, error: 'Enter a valid finite number' };
  }

  const trimmed = rawValue.trim();
  if (trimmed === '') {
    return { valid: false, error: 'Number value is required' };
  }

  if (!STRICT_NUMBER_REGEX.test(trimmed)) {
    return { valid: false, error: 'Enter a valid finite number' };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: 'Number must be finite' };
  }

  return { valid: true, value: Object.is(parsed, -0) ? 0 : parsed };
}

export function isValueValidForType(value, type) {
  if (type === 'boolean') return typeof value === 'boolean';
  if (type === 'string') return typeof value === 'string';
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return false;
}

const typedValueSchema = z.union([
  z.boolean(),
  z.string(),
  z.number().refine((value) => Number.isFinite(value), 'Number values must be finite'),
]);

export const settingSchema = z
  .object({
    id: z.string().refine((value) => value.trim().length > 0, 'Invalid setting id'),
    projectId: z
      .string()
      .refine((value) => value.trim().length > 0, 'Invalid project id'),
    key: z.string().regex(SETTING_KEY_REGEX, 'Invalid setting key'),
    kind: z.enum(SETTING_KINDS),
    type: z.enum(SETTING_TYPES),
    description: z.string(),
    values: z.object({
      development: typedValueSchema,
      staging: typedValueSchema,
      production: typedValueSchema,
    }),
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
  })
  .superRefine((setting, ctx) => {
    if (setting.kind === 'feature_flag' && setting.type !== 'boolean') {
      ctx.addIssue({
        code: 'custom',
        path: ['type'],
        message: 'Feature flags must have boolean type',
      });
    }

    for (const env of ['development', 'staging', 'production']) {
      if (!isValueValidForType(setting.values[env], setting.type)) {
        ctx.addIssue({
          code: 'custom',
          path: ['values', env],
          message: `Value for ${env} must match declared type ${setting.type}`,
        });
      }
    }
  });

export const settingsListResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    settings: z.array(settingSchema),
  }),
});

export const createFeatureFlagFormSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, 'Key is required')
    .regex(
      SETTING_KEY_REGEX,
      'Key must start with a lowercase letter and contain only lowercase letters, digits, or underscores (max 64 characters)',
    ),
  description: z.string().trim().max(500, 'Description must not exceed 500 characters'),
  confirmProduction: z.boolean().refine((value) => value === true, {
    message: 'Confirm that this flag will be created in production',
  }),
});

const rawConfigValueSchema = z.union([z.boolean(), z.string()]);

export const createConfigurationFormSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'Key is required')
      .regex(
        SETTING_KEY_REGEX,
        'Key must start with a lowercase letter and contain only lowercase letters, digits, or underscores (max 64 characters)',
      ),
    description: z.string().trim().max(500, 'Description must not exceed 500 characters'),
    type: z.enum(SETTING_TYPES, 'Select a valid configuration type'),
    values: z.object({
      development: rawConfigValueSchema,
      staging: rawConfigValueSchema,
      production: rawConfigValueSchema,
    }),
    confirmProduction: z.boolean().refine((value) => value === true, {
      message: 'Confirm that this configuration will be created in production',
    }),
  })
  .superRefine((data, ctx) => {
    for (const env of ['development', 'staging', 'production']) {
      const value = data.values[env];
      if (data.type === 'boolean' && typeof value !== 'boolean') {
        ctx.addIssue({
          code: 'custom',
          path: ['values', env],
          message: 'Select true or false',
        });
      } else if (data.type === 'number') {
        const parsed = parseFiniteNumberInput(value);
        if (!parsed.valid) {
          ctx.addIssue({
            code: 'custom',
            path: ['values', env],
            message: parsed.error,
          });
        }
      } else if (data.type === 'string' && typeof value !== 'string') {
        ctx.addIssue({
          code: 'custom',
          path: ['values', env],
          message: 'Value must be a string',
        });
      }
    }
  });

export const editSettingDescriptionFormSchema = z.object({
  description: z.string().trim().max(500, 'Description must not exceed 500 characters'),
});

export const deleteSettingResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    message: z.string().min(1),
  }),
});

export const settingResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    setting: settingSchema,
  }),
});

export { environmentSchema };
