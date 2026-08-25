export const RANGE_MS = { '1h': 3_600_000, '24h': 86_400_000, '7d': 604_800_000, '30d': 2_592_000_000 } as const;
export type TimeRange = keyof typeof RANGE_MS;

export function rangeStart(range: TimeRange, now = new Date()): Date {
  return new Date(now.getTime() - RANGE_MS[range]);
}
