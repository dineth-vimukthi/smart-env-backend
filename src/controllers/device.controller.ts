import type { Request, Response } from 'express';
import { getDeviceDetails, listDevices } from '../services/device.service';
import { sendSuccess } from '../utils/apiResponse';
import { serializeReading, serializeSettings } from '../utils/serialize';
import { deviceIdParamSchema, paginationSchema } from '../validators/reading.validator';

export async function devices(request: Request, response: Response): Promise<void> {
  const query = paginationSchema.extend({ limit: paginationSchema.shape.limit.default(20) }).parse(request.query);
  sendSuccess(response, await listDevices(query.page, query.limit));
}

export async function deviceDetails(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const result = await getDeviceDetails(deviceId);
  sendSuccess(response, {
    ...result,
    latestReading: result.latestReading ? serializeReading(result.latestReading) : null,
    settings: result.settings ? serializeSettings(result.settings) : null,
  });
}
