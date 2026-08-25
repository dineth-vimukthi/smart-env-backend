import type { Request, Response } from 'express';
import { getSettings, updateSettings } from '../services/settings.service';
import { sendSuccess } from '../utils/apiResponse';
import { serializeSettings } from '../utils/serialize';
import { deviceIdParamSchema } from '../validators/reading.validator';
import { settingsSchema } from '../validators/settings.validator';

export async function settings(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  sendSuccess(response, serializeSettings(await getSettings(deviceId)));
}

export async function saveSettings(request: Request, response: Response): Promise<void> {
  const { deviceId } = deviceIdParamSchema.parse(request.params);
  const input = settingsSchema.parse(request.body);
  const result = await updateSettings(deviceId, input);
  sendSuccess(response, { settings: serializeSettings(result.settings), delivery: result.delivery }, 'Settings updated successfully');
}
