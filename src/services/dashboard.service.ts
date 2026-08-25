import { AlertStatus } from '@prisma/client';
import { prisma } from '../config/database';

export async function getDashboardSummary(requestedDeviceId?: string) {
  const device = requestedDeviceId
    ? await prisma.device.findUnique({ where: { deviceId: requestedDeviceId } })
    : await prisma.device.findFirst({ orderBy: [{ status: 'asc' }, { createdAt: 'asc' }] });
  if (!device) return { device: null, latestReading: null, activeAlerts: 0 };
  const [latestReading, activeAlerts] = await Promise.all([
    prisma.sensorReading.findFirst({ where: { deviceId: device.deviceId }, orderBy: { recordedAt: 'desc' } }),
    prisma.alert.count({ where: { deviceId: device.deviceId, status: AlertStatus.ACTIVE } }),
  ]);
  return { device, latestReading, activeAlerts };
}
