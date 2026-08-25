import { Router } from 'express';
import { alerts, deviceAlerts, resolve } from '../controllers/alert.controller';
export const alertRouter = Router().get('/', alerts).patch('/:id/resolve', resolve);
export const deviceAlertRouter = Router().get('/:deviceId/alerts', deviceAlerts);
