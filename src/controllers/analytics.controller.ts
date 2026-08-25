import type { Request, Response } from 'express';
import { getAnalytics, getEnvironmentChart } from '../services/analytics.service';
import { getPredictions } from '../services/prediction.service';
import { sendSuccess } from '../utils/apiResponse';
import { analyticsQuerySchema, chartQuerySchema, deviceIdParamSchema } from '../validators/reading.validator';

export async function analytics(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const { range } = analyticsQuerySchema.parse(request.query);
  sendSuccess(response, await getAnalytics(deviceId, range));
}

export async function environmentChart(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const { range } = chartQuerySchema.parse(request.query);
  const includeForecast = request.query.forecast === 'true' || request.query.includeForecast === 'true';
  sendSuccess(response, await getEnvironmentChart(deviceId, range, includeForecast));
}

export async function predictions(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  sendSuccess(response, await getPredictions(deviceId));
}
