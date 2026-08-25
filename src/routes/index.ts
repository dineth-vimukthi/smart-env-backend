import { Router } from 'express';
import { alertRouter, deviceAlertRouter } from './alert.routes';
import { analyticsRouter } from './analytics.routes';
import { dashboardRouter } from './dashboard.routes';
import { deviceRouter } from './device.routes';
import { readingRouter } from './reading.routes';
import { settingsRouter } from './settings.routes';

export const apiRouter = Router();
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/devices', deviceRouter);
apiRouter.use('/devices', readingRouter);
apiRouter.use('/devices', analyticsRouter);
apiRouter.use('/devices', deviceAlertRouter);
apiRouter.use('/devices', settingsRouter);
apiRouter.use('/alerts', alertRouter);
