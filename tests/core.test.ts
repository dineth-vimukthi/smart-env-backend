import { describe, expect, it } from 'vitest';
import { calculateMotionEvents } from '../src/utils/motion';
import { calculateHumidityStatus, calculateLightStatus, calculateTemperatureStatus } from '../src/utils/status';
import { settingsSchema } from '../src/validators/settings.validator';
import { telemetrySchema } from '../src/validators/telemetry.validator';
import { deviceStatusSchema } from '../src/validators/status.validator';
import { calculateDewPoint, calculateHeatIndex, evaluateComfort, evaluateMoldRisk } from '../src/services/prediction.service';

describe('threshold helpers', () => {
  it('treats exact thresholds as normal', () => {
    expect(calculateTemperatureStatus(30, 18, 30)).toBe('NORMAL');
    expect(calculateHumidityStatus(30, 30, 75)).toBe('NORMAL');
    expect(calculateLightStatus(500, 500, 3000)).toBe('NORMAL');
  });
  it('detects out-of-range values', () => {
    expect(calculateTemperatureStatus(31, 18, 30)).toBe('HIGH');
    expect(calculateHumidityStatus(20, 30, 75)).toBe('LOW');
    expect(calculateLightStatus(3500, 500, 3000)).toBe('BRIGHT');
  });
  it('handles digital LDR (0 and 1)', () => {
    expect(calculateLightStatus(1, 500, 3000)).toBe('BRIGHT');
    expect(calculateLightStatus(0, 500, 3000)).toBe('DARK');
  });
});

describe('motion analytics', () => {
  it('uses cumulative deltas and handles resets', () => {
    expect(calculateMotionEvents([11, 13, 2, 5], 10)).toBe(8);
    expect(calculateMotionEvents([5])).toBe(0);
  });
});

describe('validation', () => {
  it('rejects malformed telemetry', () => {
    expect(telemetrySchema.safeParse({ device_id: 'ESP32_01' }).success).toBe(false);
  });
  it('requires coherent settings', () => {
    const result = settingsSchema.safeParse({ highTemperature: 18, lowTemperature: 18, highHumidity: 75, lowHumidity: 30, lowLight: 500, highLight: 3000, samplingIntervalSeconds: 10, publishIntervalSeconds: 2 });
    expect(result.success).toBe(false);
  });
  it('accepts ESP32 status payloads with device_status or status', () => {
    const parsed1 = deviceStatusSchema.safeParse({
      device_id: 'ESP32_02',
      device_status: 'ONLINE',
      timestamp: '2026-08-25T12:00:00Z',
    });
    expect(parsed1.success).toBe(true);
    if (parsed1.success) {
      expect(parsed1.data.status).toBe('ONLINE');
    }

    const parsed2 = deviceStatusSchema.safeParse({
      device_id: 'ESP32_02',
      status: 'OFFLINE',
      timestamp: '2026-08-25T12:00:00Z',
    });
    expect(parsed2.success).toBe(true);
    if (parsed2.success) {
      expect(parsed2.data.status).toBe('OFFLINE');
    }
  });
});

describe('predictive calculations', () => {
  it('calculates heat index / feels like correctly', () => {
    const hi = calculateHeatIndex(27, 65);
    expect(hi).toBeGreaterThan(26);
    expect(hi).toBeLessThan(32);
  });

  it('calculates dew point correctly', () => {
    const dp = calculateDewPoint(25, 60);
    expect(dp).toBeCloseTo(16.7, 0);
  });

  it('evaluates comfort and mold risk', () => {
    const comfort = evaluateComfort(23, 50);
    expect(comfort.comfortStatus).toBe('Optimal Comfort');

    const mold = evaluateMoldRisk(28, 85);
    expect(mold.riskLevel).toBe('CRITICAL');
  });
});

