import 'dotenv/config';
import { z } from 'zod';

const numberFromEnv = (fallback: number) => z.coerce.number().finite().default(fallback);
const integerFromEnv = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required').refine((value) => value.startsWith('postgresql://') || value.startsWith('postgres://'), 'DATABASE_URL must be a PostgreSQL URL'),
  FRONTEND_URL: z.string().min(1).default('http://localhost:3000'),
  MQTT_BROKER_URL: z.string().url().refine((value) => value.startsWith('mqtts://'), 'MQTT_BROKER_URL must use mqtts://'),
  MQTT_USERNAME: z.string().min(1, 'MQTT_USERNAME is required'),
  MQTT_PASSWORD: z.string().min(1, 'MQTT_PASSWORD is required'),
  MQTT_CLIENT_ID: z.string().min(1).default('smart-environment-backend'),
  MQTT_TELEMETRY_TOPIC: z.string().min(1).default('smart-environment/+/telemetry'),
  MQTT_STATUS_TOPIC: z.string().min(1).default('smart-environment/+/status'),
  MQTT_CONFIG_ACK_TOPIC: z.string().min(1).default('smart-environment/+/config/ack'),
  MQTT_TOPIC_PREFIX: z.string().min(1).default('smart-environment'),
  DEVICE_OFFLINE_TIMEOUT_SECONDS: integerFromEnv(60),
  DEFAULT_HIGH_TEMPERATURE: numberFromEnv(30),
  DEFAULT_LOW_TEMPERATURE: numberFromEnv(18),
  DEFAULT_HIGH_HUMIDITY: numberFromEnv(75),
  DEFAULT_LOW_HUMIDITY: numberFromEnv(30),
  DEFAULT_LOW_LIGHT: numberFromEnv(500),
  DEFAULT_HIGH_LIGHT: numberFromEnv(3000),
  DEFAULT_SAMPLING_INTERVAL_SECONDS: integerFromEnv(2),
  DEFAULT_PUBLISH_INTERVAL_SECONDS: integerFromEnv(10),
}).superRefine((value, context) => {
  const checks: Array<[boolean, keyof typeof value, string]> = [
    [value.DEFAULT_HIGH_TEMPERATURE > value.DEFAULT_LOW_TEMPERATURE, 'DEFAULT_HIGH_TEMPERATURE', 'must exceed DEFAULT_LOW_TEMPERATURE'],
    [value.DEFAULT_HIGH_HUMIDITY > value.DEFAULT_LOW_HUMIDITY, 'DEFAULT_HIGH_HUMIDITY', 'must exceed DEFAULT_LOW_HUMIDITY'],
    [value.DEFAULT_HIGH_LIGHT > value.DEFAULT_LOW_LIGHT, 'DEFAULT_HIGH_LIGHT', 'must exceed DEFAULT_LOW_LIGHT'],
    [value.DEFAULT_PUBLISH_INTERVAL_SECONDS >= value.DEFAULT_SAMPLING_INTERVAL_SECONDS, 'DEFAULT_PUBLISH_INTERVAL_SECONDS', 'must be at least DEFAULT_SAMPLING_INTERVAL_SECONDS'],
  ];
  for (const [valid, path, message] of checks) if (!valid) context.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`).join('\n');
  throw new Error(`Invalid environment configuration:\n${details}`);
}

export const env = parsed.data;
export const allowedOrigins = env.FRONTEND_URL.split(',').map((origin) => origin.trim()).filter(Boolean);
export type Environment = typeof env;
