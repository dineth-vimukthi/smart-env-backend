import { Router } from 'express';
import { dashboardSummary } from '../controllers/dashboard.controller';
export const dashboardRouter = Router().get('/summary', dashboardSummary);
