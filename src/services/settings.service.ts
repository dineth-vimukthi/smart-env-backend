import { prisma } from '../config/database';
import { AppError } from '../utils/errors';
import { serializeSettings } from '../utils/serialize';
import type { SettingsInput } from '../validators/settings.validator';
import { mqttService } from './mqtt.service';

export async function getSettings(deviceId: string) {
  const settings = await prisma.deviceSetting.findUnique({ where: { deviceId } });
  if (!settings) throw new AppError('Device settings not found', 404);
  return settings;
}

export async function updateSettings(deviceId: string, input: SettingsInput) {
  if (!await prisma.device.findUnique({ where: { deviceId }, select: { id: true } })) throw new AppError('Device not found', 404);
  const settings = await prisma.deviceSetting.upsert({ where: { deviceId }, update: input, create: { deviceId, ...input } });
  const plain = serializeSettings(settings);
  const delivery = await mqttService.publishConfiguration(deviceId, {
    high_temperature: plain.highTemperature, low_temperature: plain.lowTemperature,
    high_humidity: plain.highHumidity, low_humidity: plain.lowHumidity,
    low_light: plain.lowLight, high_light: plain.highLight,
    sampling_interval_seconds: plain.samplingIntervalSeconds,
    publish_interval_seconds: plain.publishIntervalSeconds,
  });
  return { settings, delivery };
}
