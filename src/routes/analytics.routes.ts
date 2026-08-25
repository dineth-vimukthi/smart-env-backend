import { Router } from 'express';
import { analytics, environmentChart, predictions } from '../controllers/analytics.controller';
export const analyticsRouter = Router()
  .get('/:deviceId/analytics', analytics)
  .get('/:deviceId/analytics/predictions', predictions)
  .get('/:deviceId/charts/environment', environmentChart);

