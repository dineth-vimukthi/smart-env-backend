import type { Request, Response } from 'express';
import { getDashboardSummary } from '../services/dashboard.service';
import { sendSuccess } from '../utils/apiResponse';
import { serializeReading } from '../utils/serialize';

export async function dashboardSummary(request: Request, response: Response): Promise<void> {
  const deviceId = typeof request.query.deviceId === 'string' ? request.query.deviceId : undefined;
  const result = await getDashboardSummary(deviceId);
  sendSuccess(response, { ...result, latestReading: result.latestReading ? serializeReading(result.latestReading) : null });
}
