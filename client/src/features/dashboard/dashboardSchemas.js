import { z } from 'zod';

export const ENVIRONMENTS = Object.freeze(['development', 'staging', 'production']);
export const DEFAULT_ENVIRONMENT = 'development';

export const environmentSchema = z.enum(ENVIRONMENTS);

const settingValueSchema = z.union([
  z.boolean(),
  z.string(),
  z.number().refine((value) => Number.isFinite(value), 'Value must be finite'),
]);

const auditActorSchema = z
  .object({
    id: z.string().refine((value) => value.trim().length > 0, 'Invalid actor id'),
    name: z.string().optional(),
    email: z.string().optional(),
  })
  .nullable();

const auditSnapshotSchema = z
  .object({
    key: z.string().refine((value) => value.trim().length > 0, 'Invalid snapshot key'),
    kind: z.enum(['feature_flag', 'configuration']),
    type: z.enum(['boolean', 'string', 'number']),
    description: z.string(),
    values: z.object({
      development: settingValueSchema,
      staging: settingValueSchema,
      production: settingValueSchema,
    }),
  })
  .nullable();

export const auditEventSchema = z.object({
  id: z.string().refine((value) => value.trim().length > 0, 'Invalid event id'),
  projectId: z.string().refine((value) => value.trim().length > 0, 'Invalid project id'),
  actor: auditActorSchema,
  key: z.string().refine((value) => value.trim().length > 0, 'Invalid setting key'),
  action: z.enum(['created', 'updated', 'deleted']),
  environments: z.array(environmentSchema),
  before: auditSnapshotSchema,
  after: auditSnapshotSchema,
  createdAt: z
    .string()
    .refine(
      (value) => value.trim().length > 0 && !Number.isNaN(Date.parse(value)),
      'Invalid event timestamp',
    ),
});

export const dashboardDataSchema = z.object({
  environment: environmentSchema,
  projectCount: z.number().int().min(0),
  counts: z.object({
    featureFlags: z
      .object({
        total: z.number().int().min(0),
        enabled: z.number().int().min(0),
        disabled: z.number().int().min(0),
      })
      .refine(
        (flags) => flags.enabled + flags.disabled === flags.total,
        'Feature flag counts must sum to total',
      ),
    configurations: z.object({
      total: z.number().int().min(0),
    }),
  }),
  recentChanges: z.array(auditEventSchema),
});

export const dashboardResponseSchema = z.object({
  success: z.literal(true),
  data: dashboardDataSchema,
});
