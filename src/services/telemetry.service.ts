import { AlertType, DeviceStatus, type DeviceSetting } from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { calculateHumidityStatus, calculateLightStatus, calculateTemperatureStatus } from '../utils/status';
import { telemetrySchema, type TelemetryPayload } from '../validators/telemetry.validator';
import { reconcileThresholdAlerts, resolveOfflineAlert, type Violation } from './alert.service';

const defaultSettings = () => ({
  highTemperature: env.DEFAULT_HIGH_TEMPERATURE, lowTemperature: env.DEFAULT_LOW_TEMPERATURE,
  highHumidity: env.DEFAULT_HIGH_HUMIDITY, lowHumidity: env.DEFAULT_LOW_HUMIDITY,
  lowLight: env.DEFAULT_LOW_LIGHT, highLight: env.DEFAULT_HIGH_LIGHT,
  samplingIntervalSeconds: env.DEFAULT_SAMPLING_INTERVAL_SECONDS,
  publishIntervalSeconds: env.DEFAULT_PUBLISH_INTERVAL_SECONDS,
});

function violations(payload: TelemetryPayload, settings: DeviceSetting): Violation[] {
  const result: Violation[] = [];
  const highTemperature = Number(settings.highTemperature), lowTemperature = Number(settings.lowTemperature);
  const highHumidity = Number(settings.highHumidity), lowHumidity = Number(settings.lowHumidity);
  const highLight = Number(settings.highLight), lowLight = Number(settings.lowLight);
  if (payload.temperature > highTemperature) result.push({ type: AlertType.HIGH_TEMPERATURE, value: payload.temperature, threshold: highTemperature, message: 'Temperature exceeded the configured high threshold.' });
  if (payload.temperature < lowTemperature) result.push({ type: AlertType.LOW_TEMPERATURE, value: payload.temperature, threshold: lowTemperature, message: 'Temperature fell below the configured low threshold.' });
  if (payload.humidity > highHumidity) result.push({ type: AlertType.HIGH_HUMIDITY, value: payload.humidity, threshold: highHumidity, message: 'Humidity exceeded the configured high threshold.' });
  if (payload.humidity < lowHumidity) result.push({ type: AlertType.LOW_HUMIDITY, value: payload.humidity, threshold: lowHumidity, message: 'Humidity fell below the configured low threshold.' });
  if (payload.light > 1) {
    if (payload.light > highLight) result.push({ type: AlertType.HIGH_LIGHT, value: payload.light, threshold: highLight, message: 'Light intensity exceeded the configured high threshold.' });
    if (payload.light < lowLight) result.push({ type: AlertType.LOW_LIGHT, value: payload.light, threshold: lowLight, message: 'Light intensity fell below the configured low threshold.' });
  }
  return result;
}

export async function processTelemetry(input: unknown) {
  const payload = telemetrySchema.parse(input);
  const receivedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.device.findUnique({ where: { deviceId: payload.device_id }, select: { id: true } });
    if (!existing) logger.info('Auto-registering device', { deviceId: payload.device_id });
    await tx.device.upsert({
      where: { deviceId: payload.device_id },
      update: { status: DeviceStatus.ONLINE, lastSeenAt: receivedAt },
      create: { deviceId: payload.device_id, name: payload.device_id, status: DeviceStatus.ONLINE, lastSeenAt: receivedAt },
    });
    const settings = await tx.deviceSetting.upsert({
      where: { deviceId: payload.device_id }, update: {},
      create: { deviceId: payload.device_id, ...defaultSettings() },
    });
    const reading = await tx.sensorReading.create({ data: {
      deviceId: payload.device_id, temperature: payload.temperature, humidity: payload.humidity,
      light: payload.light, motion: payload.motion, motionCount: payload.motion_count,
      wifiSignal: payload.wifi_signal, recordedAt: new Date(payload.timestamp),
      temperatureStatus: calculateTemperatureStatus(payload.temperature, Number(settings.lowTemperature), Number(settings.highTemperature)),
      humidityStatus: calculateHumidityStatus(payload.humidity, Number(settings.lowHumidity), Number(settings.highHumidity)),
      lightStatus: calculateLightStatus(payload.light, Number(settings.lowLight), Number(settings.highLight)),
    }});
    await reconcileThresholdAlerts(tx, payload.device_id, reading.id, violations(payload, settings), receivedAt);
    await resolveOfflineAlert(tx, payload.device_id, receivedAt);
    return reading;
  });
  logger.info('Telemetry processed', { deviceId: payload.device_id, readingId: result.id });
  return result;
}
