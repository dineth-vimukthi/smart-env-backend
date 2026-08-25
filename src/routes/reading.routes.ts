import { Router } from 'express';
import { createDevelopmentReading, history, latest } from '../controllers/reading.controller';
export const readingRouter = Router()
  .get('/:deviceId/readings/latest', latest)
  .get('/:deviceId/readings', history)
  .post('/:deviceId/readings', createDevelopmentReading);
