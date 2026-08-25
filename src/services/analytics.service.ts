import { Prisma } from '@prisma/client';
import { prisma } from '../config/database';
import { rangeStart, type TimeRange } from '../utils/date';
import { assertDevice } from './reading.service';

interface AggregateRow {
  avg_temperature: Prisma.Decimal | null; min_temperature: Prisma.Decimal | null; max_temperature: Prisma.Decimal | null;
  avg_humidity: Prisma.Decimal | null; min_humidity: Prisma.Decimal | null; max_humidity: Prisma.Decimal | null;
  avg_light: Prisma.Decimal | null; min_light: Prisma.Decimal | null; max_light: Prisma.Decimal | null;
}
interface MotionRow { events: bigint | number | null }
interface ChartRow { timestamp: Date; temperature: Prisma.Decimal; humidity: Prisma.Decimal; light: Prisma.Decimal }

const value = (input: Prisma.Decimal | null): number | null => input === null ? null : Number(input);

export async function getAnalytics(deviceId: string, range: Exclude<TimeRange, '1h'>) {
  await assertDevice(deviceId);
  const from = rangeStart(range);
  const [aggregateRows, motionRows] = await Promise.all([
    prisma.$queryRaw<AggregateRow[]>`
      SELECT AVG("temperature") AS avg_temperature, MIN("temperature") AS min_temperature, MAX("temperature") AS max_temperature,
             AVG("humidity") AS avg_humidity, MIN("humidity") AS min_humidity, MAX("humidity") AS max_humidity,
             AVG("light") AS avg_light, MIN("light") AS min_light, MAX("light") AS max_light
      FROM "SensorReading" WHERE "deviceId" = ${deviceId} AND "recordedAt" >= ${from}`,
    prisma.$queryRaw<MotionRow[]>`
      SELECT COALESCE(SUM("motionCount"), 0)::bigint AS events
      FROM "SensorReading"
      WHERE "deviceId" = ${deviceId} AND "recordedAt" >= ${from}`,
  ]);
  const row = aggregateRows[0];
  return {
    temperature: { average: value(row?.avg_temperature ?? null), minimum: value(row?.min_temperature ?? null), maximum: value(row?.max_temperature ?? null) },
    humidity: { average: value(row?.avg_humidity ?? null), minimum: value(row?.min_humidity ?? null), maximum: value(row?.max_humidity ?? null) },
    light: { average: value(row?.avg_light ?? null), minimum: value(row?.min_light ?? null), maximum: value(row?.max_light ?? null) },
    motion: { events: Number(motionRows[0]?.events ?? 0) },
  };
}

export async function getEnvironmentChart(deviceId: string, range: TimeRange, includeForecast = false) {
  await assertDevice(deviceId);
  const from = rangeStart(range);
  const bucket = { '1h': '1 minute', '24h': '5 minutes', '7d': '1 hour', '30d': '6 hours' }[range];
  const rows = await prisma.$queryRaw<ChartRow[]>(Prisma.sql`
    SELECT date_bin(${bucket}::interval, "recordedAt", TIMESTAMP '2000-01-01') AS timestamp,
           AVG("temperature") AS temperature, AVG("humidity") AS humidity, AVG("light") AS light
    FROM "SensorReading"
    WHERE "deviceId" = ${deviceId} AND "recordedAt" >= ${from}
    GROUP BY 1 ORDER BY 1 ASC`);

  const result = rows.map((row) => ({
    timestamp: row.timestamp,
    temperature: Number(Number(row.temperature).toFixed(1)),
    humidity: Number(Number(row.humidity).toFixed(1)),
    light: Number(Number(row.light).toFixed(1)),
    isForecast: false,
  }));

  if (includeForecast && result.length >= 2) {
    const last = result[result.length - 1];
    const prev = result[Math.max(0, result.length - 6)];
    if (last && prev) {
      const timeDeltaHours = (new Date(last.timestamp).getTime() - new Date(prev.timestamp).getTime()) / (1000 * 3600);
      const tempSlope = timeDeltaHours > 0 ? (last.temperature - prev.temperature) / timeDeltaHours : 0;
      const humSlope = timeDeltaHours > 0 ? (last.humidity - prev.humidity) / timeDeltaHours : 0;

      // Generate 4 forecast points: +15m, +30m, +45m, +60m
      const lastDate = new Date(last.timestamp).getTime();
      for (let step = 1; step <= 4; step++) {
        const forecastTime = new Date(lastDate + step * 15 * 60 * 1000);
        const hoursAhead = (step * 15) / 60;
        result.push({
          timestamp: forecastTime,
          temperature: Number(Math.max(10, Math.min(45, last.temperature + tempSlope * hoursAhead)).toFixed(1)),
          humidity: Number(Math.max(10, Math.min(99, last.humidity + humSlope * hoursAhead)).toFixed(1)),
          light: last.light,
          isForecast: true,
        });
      }
    }
  }

  return result;
}
