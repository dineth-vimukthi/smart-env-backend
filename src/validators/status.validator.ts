import { z } from 'zod';

export const deviceStatusSchema = z.object({
  device_id: z.string().trim().regex(/^[A-Za-z0-9_-]{1,100}$/),
  status: z.enum(['ONLINE', 'OFFLINE']).optional(),
  device_status: z.enum(['ONLINE', 'OFFLINE']).optional(),
  timestamp: z.string().datetime({ offset: true }),
}).transform((data) => {
  const resolvedStatus = data.status ?? data.device_status;
  if (!resolvedStatus) {
    throw new Error('Either status or device_status must be provided');
  }
  return {
    device_id: data.device_id,
    status: resolvedStatus,
    timestamp: data.timestamp,
  };
});

export const configAckSchema = z.object({
  device_id: z.string().trim().regex(/^[A-Za-z0-9_-]{1,100}$/),
  success: z.boolean(),
  timestamp: z.string().datetime({ offset: true }),
  message: z.string().max(500).optional(),
}).strict();
