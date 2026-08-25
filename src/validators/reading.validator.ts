import { z } from 'zod';

export const deviceIdParamSchema = z.object({ deviceId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/) });
export const alertIdParamSchema = z.object({ id: z.string().uuid() });
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const readingsQuerySchema = paginationSchema.extend({
  range: z.enum(['1h', '24h', '7d', '30d']).default('24h'),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).superRefine((value, context) => {
  if ((value.from && !value.to) || (!value.from && value.to)) context.addIssue({ code: z.ZodIssueCode.custom, message: 'from and to must be provided together' });
  if (value.from && value.to && new Date(value.from) >= new Date(value.to)) context.addIssue({ code: z.ZodIssueCode.custom, message: 'from must be before to' });
});
export const analyticsQuerySchema = z.object({ range: z.enum(['24h', '7d', '30d']).default('24h') });
export const chartQuerySchema = z.object({ range: z.enum(['1h', '24h', '7d', '30d']).default('24h') });
