import { EnvironmentStatus, LightStatus } from '@prisma/client';

export function calculateTemperatureStatus(value: number, low: number, high: number): EnvironmentStatus {
  if (value < low) return EnvironmentStatus.LOW;
  if (value > high) return EnvironmentStatus.HIGH;
  return EnvironmentStatus.NORMAL;
}
export function calculateHumidityStatus(value: number, low: number, high: number): EnvironmentStatus {
  if (value < low) return EnvironmentStatus.LOW;
  if (value > high) return EnvironmentStatus.HIGH;
  return EnvironmentStatus.NORMAL;
}
export function calculateLightStatus(value: number, low: number, high: number): LightStatus {
  if (value <= 1) {
    return value >= 1 ? LightStatus.BRIGHT : LightStatus.DARK;
  }
  if (value < low) return LightStatus.DARK;
  if (value > high) return LightStatus.BRIGHT;
  return LightStatus.NORMAL;
}
