import { AlertSeverity, AlertStatus, AlertType, Prisma, type Alert } from '@prisma/client';
import { prisma } from '../config/database';
import { logger } from '../utils/logger';
import { AppError } from '../utils/errors';

export interface Violation { type: AlertType; value: number; threshold: number; message: string }

const thresholdTypes: AlertType[] = [
  AlertType.HIGH_TEMPERATURE, AlertType.LOW_TEMPERATURE, AlertType.HIGH_HUMIDITY,
  AlertType.LOW_HUMIDITY, AlertType.LOW_LIGHT, AlertType.HIGH_LIGHT,
];

export async function reconcileThresholdAlerts(
  tx: Prisma.TransactionClient,
  deviceId: string,
  readingId: string,
  violations: Violation[],
  now: Date,
): Promise<void> {
  const activeTypes = violations.map((item) => item.type);
  await tx.alert.updateMany({
    where: { deviceId, status: AlertStatus.ACTIVE, type: { in: thresholdTypes, notIn: activeTypes } },
    data: { status: AlertStatus.RESOLVED, resolvedAt: now },
  });
  if (violations.length === 0) return;
  const result = await tx.alert.createMany({
    data: violations.map((item) => ({
      deviceId, readingId, type: item.type, severity: AlertSeverity.WARNING,
      message: item.message, value: item.value, threshold: item.threshold,
      status: AlertStatus.ACTIVE, triggeredAt: now,
    })),
    skipDuplicates: true,
  });
  if (result.count > 0) logger.warn('Threshold alert created', { deviceId, count: result.count, types: activeTypes });
}

export async function createOfflineAlert(deviceId: string, now = new Date()): Promise<void> {
  await prisma.alert.createMany({ data: [{
    deviceId, type: AlertType.DEVICE_OFFLINE, severity: AlertSeverity.CRITICAL,
    message: 'Device has stopped reporting and is offline.', status: AlertStatus.ACTIVE, triggeredAt: now,
  }], skipDuplicates: true });
}

export async function resolveOfflineAlert(tx: Prisma.TransactionClient, deviceId: string, now = new Date()): Promise<void> {
  const result = await tx.alert.updateMany({
    where: { deviceId, type: AlertType.DEVICE_OFFLINE, status: AlertStatus.ACTIVE },
    data: { status: AlertStatus.RESOLVED, resolvedAt: now },
  });
  if (result.count) logger.info('Device offline alert resolved', { deviceId });
}

interface AlertFilters { deviceId?: string | undefined; status?: AlertStatus | undefined; type?: AlertType | undefined; severity?: AlertSeverity | undefined; page: number; limit: number }
export async function listAlerts(filters: AlertFilters) {
  const where: Prisma.AlertWhereInput = {
    ...(filters.deviceId ? { deviceId: filters.deviceId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.severity ? { severity: filters.severity } : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.alert.findMany({ where, orderBy: { triggeredAt: 'desc' }, skip: (filters.page - 1) * filters.limit, take: filters.limit }),
    prisma.alert.count({ where }),
  ]);
  return { items, pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
}

export async function resolveAlert(id: string): Promise<Alert> {
  const alert = await prisma.alert.findUnique({ where: { id } });
  if (!alert) throw new AppError('Alert not found', 404);
  if (alert.status === AlertStatus.RESOLVED) return alert;
  return prisma.alert.update({ where: { id }, data: { status: AlertStatus.RESOLVED, resolvedAt: new Date() } });
}
