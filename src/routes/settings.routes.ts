import { Router } from 'express';
import { saveSettings, settings } from '../controllers/settings.controller';
export const settingsRouter = Router().get('/:deviceId/settings', settings).put('/:deviceId/settings', saveSettings);
