import type { Request, Response } from 'express';
import { env } from '../config/env';
import { latestReading, readingHistory } from '../services/reading.service';
import { processTelemetry } from '../services/telemetry.service';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/errors';
import { serializeReading } from '../utils/serialize';
import { deviceIdParamSchema, readingsQuerySchema } from '../validators/reading.validator';

export async function latest(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const reading = await latestReading(deviceId);
  sendSuccess(response, reading ? serializeReading(reading) : null);
}

export async function history(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const query = readingsQuerySchema.parse(request.query);
  const result = await readingHistory(deviceId, query);
  sendSuccess(response, { ...result, items: result.items.map(serializeReading) });
}

export async function createDevelopmentReading(request: Request, response: Response): Promise<void> {
  if (env.NODE_ENV === 'production') throw new AppError('Route not found', 404);
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const body = request.body as Record<string, unknown>;
  if (body.device_id !== undefined && body.device_id !== deviceId) throw new AppError('Route and payload device IDs do not match', 400);
  const reading = await processTelemetry({ ...body, device_id: deviceId });
  sendSuccess(response, serializeReading(reading), 'Reading processed successfully', 201);
}
