import type { Alert, DeviceSetting, SensorReading } from '@prisma/client';

export const serializeReading = (reading: SensorReading) => ({
  ...reading,
  temperature: Number(reading.temperature),
  humidity: Number(reading.humidity),
  light: Number(reading.light),
});

export const serializeSettings = (settings: DeviceSetting) => ({
  ...settings,
  highTemperature: Number(settings.highTemperature), lowTemperature: Number(settings.lowTemperature),
  highHumidity: Number(settings.highHumidity), lowHumidity: Number(settings.lowHumidity),
  lowLight: Number(settings.lowLight), highLight: Number(settings.highLight),
});

export const serializeAlert = (alert: Alert) => ({
  ...alert,
  value: alert.value === null ? null : Number(alert.value),
  threshold: alert.threshold === null ? null : Number(alert.threshold),
});
