import type { Server } from 'node:http';
import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/database';
import { mqttService } from './services/mqtt.service';
import { markStaleDevicesOffline } from './services/device.service';
import { errorFields, logger } from './utils/logger';

let server: Server | undefined;
let offlineTimer: NodeJS.Timeout | undefined;
let shuttingDown = false;

async function start(): Promise<void> {
  await prisma.$connect();
  logger.info('Database connected');
  server = app.listen(env.PORT, '0.0.0.0', () => logger.info('Server running', { port: env.PORT, host: '0.0.0.0' }));
  mqttService.start();
  offlineTimer = setInterval(() => void markStaleDevicesOffline().catch((error: unknown) => logger.error('Offline check failed', errorFields(error))), 30_000);
  offlineTimer.unref();
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Graceful shutdown started', { signal });
  if (offlineTimer) clearInterval(offlineTimer);
  if (server) await new Promise<void>((resolve) => server?.close(() => resolve()));
  await mqttService.stop();
  await prisma.$disconnect();
  logger.info('Graceful shutdown complete');
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => void shutdown(signal).then(() => process.exit(0)).catch((error: unknown) => {
  logger.error('Graceful shutdown failed', errorFields(error)); process.exit(1);
}));

process.on('unhandledRejection', (error: unknown) => logger.error('Unhandled promise rejection', errorFields(error)));
process.on('uncaughtException', (error: Error) => { logger.error('Uncaught exception', errorFields(error)); void shutdown('uncaughtException').finally(() => process.exit(1)); });

start().catch((error: unknown) => { logger.error('Startup failed', errorFields(error)); void prisma.$disconnect().finally(() => process.exit(1)); });
