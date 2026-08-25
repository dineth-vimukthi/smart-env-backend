import { z } from 'zod';

const deviceId = z.string().trim().regex(/^[A-Za-z0-9_-]{1,100}$/);
const isoTimestamp = z.string().datetime({ offset: true });

export const telemetrySchema = z.object({
  device_id: deviceId,
  temperature: z.number().finite().min(-40).max(100),
  humidity: z.number().finite().min(0).max(100),
  light: z.number().finite().min(0).max(10_000_000),
  motion: z.boolean(),
  motion_count: z.number().int().min(0),
  temperature_status: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
  humidity_status: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
  light_status: z.enum(['DARK', 'NORMAL', 'BRIGHT']).optional(),
  wifi_signal: z.number().int().min(-150).max(0),
  timestamp: isoTimestamp,
}).strict();

export type TelemetryPayload = z.infer<typeof telemetrySchema>;
