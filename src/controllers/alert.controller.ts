import { AlertSeverity, AlertStatus, AlertType } from '@prisma/client';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { listAlerts, resolveAlert } from '../services/alert.service';
import { sendSuccess } from '../utils/apiResponse';
import { serializeAlert } from '../utils/serialize';
import { alertIdParamSchema, deviceIdParamSchema, paginationSchema } from '../validators/reading.validator';

const filtersSchema = paginationSchema.extend({
  deviceId: z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional(),
  status: z.nativeEnum(AlertStatus).optional(), type: z.nativeEnum(AlertType).optional(), severity: z.nativeEnum(AlertSeverity).optional(),
});

export async function alerts(request: Request, response: Response): Promise<void> {
  const filters = filtersSchema.parse(request.query);
  const result = await listAlerts(filters);
  sendSuccess(response, { ...result, items: result.items.map(serializeAlert) });
}

export async function deviceAlerts(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const query = filtersSchema.omit({ deviceId: true }).parse(request.query);
  const result = await listAlerts({ ...query, deviceId });
  sendSuccess(response, { ...result, items: result.items.map(serializeAlert) });
}

export async function resolve(request: Request, response: Response): Promise<void> {
  const { id } = alertIdParamSchema.parse(request.params);
  sendSuccess(response, serializeAlert(await resolveAlert(id)), 'Alert resolved successfully');
}
