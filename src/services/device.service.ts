import { AlertStatus, DeviceStatus } from '@prisma/client';
import { prisma } from '../config/database';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';
import { resolveOfflineAlert } from './alert.service';

export async function listDevices(page: number, limit: number) {
  const [items, total] = await prisma.$transaction([
    prisma.device.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.device.count(),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function getDeviceDetails(deviceId: string) {
  const device = await prisma.device.findUnique({ where: { deviceId }, include: {
    settings: true,
    readings: { orderBy: { recordedAt: 'desc' }, take: 1 },
    _count: { select: { alerts: { where: { status: AlertStatus.ACTIVE } } } },
  }});
  if (!device) throw new AppError('Device not found', 404);
  const { readings, _count, ...base } = device;
  return { ...base, latestReading: readings[0] ?? null, activeAlertCount: _count.alerts };
}

export async function updateDeviceStatus(deviceId: string, status: 'ONLINE' | 'OFFLINE'): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.device.upsert({
      where: { deviceId },
      update: { status, ...(status === 'ONLINE' ? { lastSeenAt: now } : {}) },
      create: { deviceId, name: deviceId, status, ...(status === 'ONLINE' ? { lastSeenAt: now } : {}) },
    });
    await tx.deviceSetting.upsert({ where: { deviceId }, update: {}, create: { deviceId } });
    if (status === 'ONLINE') await resolveOfflineAlert(tx, deviceId, now);
    else await tx.alert.createMany({ data: [{
      deviceId, type: 'DEVICE_OFFLINE', severity: 'CRITICAL', message: 'Device has stopped reporting and is offline.',
      status: 'ACTIVE', triggeredAt: now,
    }], skipDuplicates: true });
  });
  logger.info('Device status updated', { deviceId, status });
}

export async function markStaleDevicesOffline(): Promise<number> {
  const cutoff = new Date(Date.now() - env.DEVICE_OFFLINE_TIMEOUT_SECONDS * 1000);
  const stale = await prisma.device.findMany({
    where: { status: DeviceStatus.ONLINE, OR: [{ lastSeenAt: { lt: cutoff } }, { lastSeenAt: null }] },
    select: { deviceId: true },
  });
  if (!stale.length) return 0;
  const results = await Promise.all(stale.map((item) => prisma.$transaction(async (tx) => {
    const updated = await tx.device.updateMany({
      where: { deviceId: item.deviceId, status: DeviceStatus.ONLINE, OR: [{ lastSeenAt: { lt: cutoff } }, { lastSeenAt: null }] },
      data: { status: DeviceStatus.OFFLINE },
    });
    if (!updated.count) return 0;
    await tx.alert.createMany({ data: [{ deviceId: item.deviceId, type: 'DEVICE_OFFLINE', severity: 'CRITICAL', message: 'Device has stopped reporting and is offline.', status: 'ACTIVE' }], skipDuplicates: true });
    return 1;
  })));
  const count = results.reduce<number>((sum, item) => sum + item, 0);
  if (count) logger.warn('Stale devices marked offline', { count });
  return count;
}
