import { Router } from 'express';
import { deviceDetails, devices } from '../controllers/device.controller';
export const deviceRouter = Router().get('/', devices).get('/:deviceId', deviceDetails);
