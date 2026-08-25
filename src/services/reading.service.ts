import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { AppError } from '../utils/errors';
import { rangeStart, type TimeRange } from '../utils/date';

export async function assertDevice(deviceId: string): Promise<void> {
  if (!await prisma.device.findUnique({ where: { deviceId }, select: { id: true } })) throw new AppError('Device not found', 404);
}

export async function latestReading(deviceId: string) {
  await assertDevice(deviceId);
  return prisma.sensorReading.findFirst({ where: { deviceId }, orderBy: { recordedAt: 'desc' } });
}

interface HistoryOptions { range: TimeRange; from?: string | undefined; to?: string | undefined; page: number; limit: number }
export async function readingHistory(deviceId: string, options: HistoryOptions) {
  await assertDevice(deviceId);
  const recordedAt: Prisma.DateTimeFilter = options.from && options.to
    ? { gte: new Date(options.from), lte: new Date(options.to) }
    : { gte: rangeStart(options.range) };
  const where = { deviceId, recordedAt };
  const [items, total] = await prisma.$transaction([
    prisma.sensorReading.findMany({ where, orderBy: { recordedAt: 'desc' }, skip: (options.page - 1) * options.limit, take: options.limit }),
    prisma.sensorReading.count({ where }),
  ]);
  return { items, pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) } };
}
