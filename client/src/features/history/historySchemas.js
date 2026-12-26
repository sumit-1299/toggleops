import { z } from 'zod';
import { auditEventSchema } from '../dashboard/dashboardSchemas.js';

export const ALLOWED_PAGE_SIZES = Object.freeze([10, 20, 50]);
export const DEFAULT_HISTORY_PAGE = 1;
export const DEFAULT_HISTORY_LIMIT = 20;

export const historyPaginationSchema = z
  .object({
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    limit: z.number().int().min(1).max(100),
    totalPages: z.number().int().min(0),
  })
  .refine((pagination) => {
    const expected =
      pagination.total === 0 ? 0 : Math.ceil(pagination.total / pagination.limit);
    return pagination.totalPages === expected;
  }, 'Pagination totalPages does not match total and limit');

export const historyResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    events: z.array(auditEventSchema),
    pagination: historyPaginationSchema,
  }),
});

export { auditEventSchema };
