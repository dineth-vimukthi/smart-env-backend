import { prisma } from '../config/database';
import { assertDevice } from './reading.service';

export interface ComfortAnalysis {
  feelsLikeC: number;
  dewPointC: number;
  comfortStatus: 'Optimal Comfort' | 'Slightly Humid' | 'Warm & Stuffy' | 'Cool & Dry' | 'Heat Stress Risk';
  comfortScore: number; // 0 - 100
  summary: string;
}

export interface MoldRiskAnalysis {
  riskScore: number; // 0 - 100
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  condensationRisk: boolean;
  deltaToDewPoint: number;
  recommendation: string;
}

export interface ForecastTrajectory {
  currentTempC: number;
  currentHumidity: number;
  tempTrend: 'rising' | 'falling' | 'stable';
  tempVelocityPerHour: number; // °C per hour
  humidityTrend: 'rising' | 'falling' | 'stable';
  humidityVelocityPerHour: number; // % per hour
  forecast1h: {
    temperatureC: number;
    humidityPercent: number;
  };
  forecast3h: {
    temperatureC: number;
    humidityPercent: number;
  };
  timeToThreshold?: {
    metric: 'temperature' | 'humidity';
    thresholdType: 'HIGH' | 'LOW';
    thresholdValue: number;
    estimatedMinutes: number;
    message: string;
  } | undefined;
}

export interface HourlyOccupancy {
  hour: number; // 0 - 23
  label: string; // "14:00"
  eventCount: number;
  occupancyIntensity: number; // 0 - 100%
}

export interface OccupancyProfile {
  currentPresence: 'Someone in the room' | 'Room Empty';
  isOccupied: boolean;
  totalVisitsToday: number;
  peakHourLabel: string;
  hourlyDistribution: HourlyOccupancy[];
}

export interface EnergyEfficiencyAudit {
  illuminatedHours: number;
  occupiedIlluminatedHours: number;
  wastedLightingHours: number;
  efficiencyScore: number; // 0 - 100%
  alertMessage?: string | undefined;
}

export interface PredictiveInsights {
  comfort: ComfortAnalysis;
  moldRisk: MoldRiskAnalysis;
  forecast: ForecastTrajectory;
  occupancy: OccupancyProfile;
  energy: EnergyEfficiencyAudit;
  smartRecommendations: string[];
}

// Helpers
const round = (val: number, decimals = 1): number => Number(val.toFixed(decimals));
const clamp = (val: number, min: number, max: number): number => Math.max(min, Math.min(max, val));

/**
 * Calculates Heat Index / Apparent "Feels Like" Temperature (°C)
 * based on the Steadman & Rothfusz regression equation.
 */
export function calculateHeatIndex(tempC: number, humidity: number): number {
  const tF = tempC * 1.8 + 32;
  const rh = clamp(humidity, 0, 100);

  // Simple formula for mild conditions
  let hiF = 0.5 * (tF + 61.0 + (tF - 68.0) * 1.2 + rh * 0.094);

  if (hiF >= 80) {
    // Full Rothfusz equation
    hiF =
      -42.379 +
      2.04901523 * tF +
      10.14333127 * rh -
      0.22475541 * tF * rh -
      0.00683783 * tF * tF -
      0.05481717 * rh * rh +
      0.00122874 * tF * tF * rh +
      0.00085282 * tF * rh * rh -
      0.00000199 * tF * tF * rh * rh;
  }

  const hiC = (hiF - 32) / 1.8;
  return round(hiC, 1);
}

/**
 * Calculates Dew Point (°C) using Magnus-Tetens approximation.
 */
export function calculateDewPoint(tempC: number, humidity: number): number {
  const a = 17.27;
  const b = 237.7;
  const rh = clamp(humidity, 1, 100);
  const alpha = (a * tempC) / (b + tempC) + Math.log(rh / 100.0);
  const dewPoint = (b * alpha) / (a - alpha);
  return round(dewPoint, 1);
}

export function evaluateComfort(tempC: number, humidity: number): ComfortAnalysis {
  const feelsLike = calculateHeatIndex(tempC, humidity);
  const dewPoint = calculateDewPoint(tempC, humidity);

  let status: ComfortAnalysis['comfortStatus'] = 'Optimal Comfort';
  let score = 95;
  let summary = 'Indoor temperature and humidity are in the optimal human comfort zone.';

  if (feelsLike >= 32) {
    status = 'Heat Stress Risk';
    score = 45;
    summary = `Air feels like ${feelsLike}°C. High heat & humidity risk. Increased cooling/ventilation needed.`;
  } else if (tempC > 27 || (tempC >= 25 && humidity > 65)) {
    status = 'Warm & Stuffy';
    score = 65;
    summary = `Feels like ${feelsLike}°C. Elevated humidity creates muggy conditions. Consider air circulation.`;
  } else if (humidity > 68) {
    status = 'Slightly Humid';
    score = 75;
    summary = 'Moisture levels are elevated. Keep room ventilated to maintain fresh air balance.';
  } else if (tempC < 19 || humidity < 30) {
    status = 'Cool & Dry';
    score = 70;
    summary = 'Air is relatively dry or cool. Comfortable, but may cause dryness over long periods.';
  }

  return {
    feelsLikeC: feelsLike,
    dewPointC: dewPoint,
    comfortStatus: status,
    comfortScore: score,
    summary,
  };
}

export function evaluateMoldRisk(tempC: number, humidity: number): MoldRiskAnalysis {
  const dewPoint = calculateDewPoint(tempC, humidity);
  const delta = round(Math.max(0, tempC - dewPoint), 1);
  const condensationRisk = delta <= 2.5;

  let riskScore = 10;
  let riskLevel: MoldRiskAnalysis['riskLevel'] = 'LOW';
  let recommendation = 'Low moisture hazard. Environmental conditions prevent mold germination.';

  if (humidity >= 80) {
    riskScore = 90;
    riskLevel = 'CRITICAL';
    recommendation = 'Critical humidity level! High mold growth risk within 24-48 hours. Dehumidify immediately.';
  } else if (humidity >= 70) {
    riskScore = 68;
    riskLevel = 'HIGH';
    recommendation = 'Sustained high moisture. Mold growth possible on cold surfaces. Increase airflow.';
  } else if (humidity >= 60) {
    riskScore = 38;
    riskLevel = 'MODERATE';
    recommendation = 'Moderate moisture. Safe under normal ventilation, monitor during rainy periods.';
  }

  if (condensationRisk && riskScore < 70) {
    riskScore = Math.min(85, riskScore + 25);
    riskLevel = riskScore >= 70 ? 'HIGH' : 'MODERATE';
    recommendation += ' Warning: Ambient temperature is very close to dew point — condensation likely on surfaces.';
  }

  return {
    riskScore,
    riskLevel,
    condensationRisk,
    deltaToDewPoint: delta,
    recommendation,
  };
}

export async function getPredictions(deviceId: string): Promise<PredictiveInsights> {
  await assertDevice(deviceId);

  // 1. Fetch latest 30 readings for trend regression
  const recentReadings = await prisma.sensorReading.findMany({
    where: { deviceId },
    orderBy: { recordedAt: 'desc' },
    take: 30,
  });

  const latest = recentReadings[0];
  const settings = await prisma.deviceSetting.findUnique({ where: { deviceId } });

  const currentTemp = latest ? Number(latest.temperature) : 25;
  const currentHumidity = latest ? Number(latest.humidity) : 55;
  const currentLight = latest ? Number(latest.light) : 0;
  const isOccupiedLive = latest ? latest.motion : false;

  // 2. Trend velocity calculation (linear regression over recent readings)
  let tempVelocityPerHour = 0;
  let humidityVelocityPerHour = 0;

  if (recentReadings.length >= 2 && latest) {
    const oldest = recentReadings[recentReadings.length - 1];
    if (oldest) {
      const timeDeltaHours = (latest.recordedAt.getTime() - oldest.recordedAt.getTime()) / (1000 * 3600);

      if (timeDeltaHours > 0.01) {
        const tempDiff = Number(latest.temperature) - Number(oldest.temperature);
        const humDiff = Number(latest.humidity) - Number(oldest.humidity);
        tempVelocityPerHour = round(tempDiff / timeDeltaHours, 2);
        humidityVelocityPerHour = round(humDiff / timeDeltaHours, 2);
      }
    }
  }

  // Determine trend direction
  const tempTrend =
    tempVelocityPerHour > 0.3 ? 'rising' : tempVelocityPerHour < -0.3 ? 'falling' : 'stable';
  const humidityTrend =
    humidityVelocityPerHour > 1.0 ? 'rising' : humidityVelocityPerHour < -1.0 ? 'falling' : 'stable';

  // Compute 1h and 3h forecast projections
  const forecast1hTemp = round(clamp(currentTemp + tempVelocityPerHour * 1.0, 10, 45), 1);
  const forecast1hHum = round(clamp(currentHumidity + humidityVelocityPerHour * 1.0, 10, 99), 1);

  const forecast3hTemp = round(clamp(currentTemp + tempVelocityPerHour * 3.0 * 0.7, 10, 45), 1);
  const forecast3hHum = round(clamp(currentHumidity + humidityVelocityPerHour * 3.0 * 0.7, 10, 99), 1);

  // Time to threshold check
  let timeToThreshold: ForecastTrajectory['timeToThreshold'] = undefined;
  if (settings) {
    const highTemp = Number(settings.highTemperature);
    const lowTemp = Number(settings.lowTemperature);

    if (tempVelocityPerHour > 0.5 && currentTemp < highTemp) {
      const mins = Math.round(((highTemp - currentTemp) / tempVelocityPerHour) * 60);
      if (mins > 0 && mins <= 180) {
        timeToThreshold = {
          metric: 'temperature',
          thresholdType: 'HIGH',
          thresholdValue: highTemp,
          estimatedMinutes: mins,
          message: `At current rate (+${tempVelocityPerHour}°C/h), High Temp limit (${highTemp}°C) may be reached in ~${mins} mins.`,
        };
      }
    } else if (tempVelocityPerHour < -0.5 && currentTemp > lowTemp) {
      const mins = Math.round(((currentTemp - lowTemp) / Math.abs(tempVelocityPerHour)) * 60);
      if (mins > 0 && mins <= 180) {
        timeToThreshold = {
          metric: 'temperature',
          thresholdType: 'LOW',
          thresholdValue: lowTemp,
          estimatedMinutes: mins,
          message: `At current rate (${tempVelocityPerHour}°C/h), Low Temp limit (${lowTemp}°C) may be reached in ~${mins} mins.`,
        };
      }
    }
  }

  // 3. Occupancy Profiler over past 24 hours
  const past24h = new Date(Date.now() - 24 * 3600 * 1000);
  const readings24h = await prisma.sensorReading.findMany({
    where: { deviceId, recordedAt: { gte: past24h } },
    select: { recordedAt: true, motion: true, motionCount: true, light: true },
    orderBy: { recordedAt: 'asc' },
  });

  const hourlyMap: Record<number, number> = {};
  for (let i = 0; i < 24; i++) hourlyMap[i] = 0;

  let totalVisitsToday = 0;
  let illuminatedReadings = 0;
  let occupiedIlluminatedReadings = 0;
  let wastedLightingReadings = 0;

  for (const r of readings24h) {
    const hour = r.recordedAt.getUTCHours();
    const count = r.motionCount || (r.motion ? 1 : 0);
    hourlyMap[hour] = (hourlyMap[hour] || 0) + count;
    totalVisitsToday += count;

    const isLightOn = Number(r.light) >= 1;
    const isOccupied = r.motion;

    if (isLightOn) {
      illuminatedReadings++;
      if (isOccupied) {
        occupiedIlluminatedReadings++;
      } else {
        wastedLightingReadings++;
      }
    }
  }

  // Hourly distribution
  const maxEvents = Math.max(...Object.values(hourlyMap), 1);
  let peakHour = 14;
  let maxHourCount = -1;

  const hourlyDistribution: HourlyOccupancy[] = [];
  for (let i = 0; i < 24; i++) {
    const count = hourlyMap[i] || 0;
    if (count > maxHourCount) {
      maxHourCount = count;
      peakHour = i;
    }
    hourlyDistribution.push({
      hour: i,
      label: `${String(i).padStart(2, '0')}:00`,
      eventCount: count,
      occupancyIntensity: Math.round((count / maxEvents) * 100),
    });
  }

  const peakHourLabel = `${String(peakHour).padStart(2, '0')}:00 – ${String((peakHour + 1) % 24).padStart(2, '0')}:00`;

  // Energy audit calculation
  const totalReadingsCount = Math.max(readings24h.length, 1);
  const hoursCovered = 24;
  const readingIntervalHours = hoursCovered / totalReadingsCount;

  const illuminatedHours = round(illuminatedReadings * readingIntervalHours, 1);
  const occupiedIlluminatedHours = round(occupiedIlluminatedReadings * readingIntervalHours, 1);
  const wastedLightingHours = round(wastedLightingReadings * readingIntervalHours, 1);
  const efficiencyScore =
    illuminatedReadings > 0
      ? Math.round((occupiedIlluminatedReadings / illuminatedReadings) * 100)
      : 100;

  let energyAlert: string | undefined = undefined;
  if (wastedLightingHours >= 1.5) {
    energyAlert = `Lights were ON while room was empty for ~${wastedLightingHours}h today. Consider turning off when vacant.`;
  }

  // 4. Comfort & Mold Analysis
  const comfort = evaluateComfort(currentTemp, currentHumidity);
  const moldRisk = evaluateMoldRisk(currentTemp, currentHumidity);

  // 5. Actionable Smart Recommendations
  const recommendations: string[] = [];

  if (isOccupiedLive) {
    recommendations.push('Room is currently occupied. Active environmental optimization enabled.');
  } else {
    recommendations.push('Room is currently empty. Baseline energy conservation active.');
  }

  if (comfort.comfortStatus === 'Warm & Stuffy' || comfort.comfortStatus === 'Heat Stress Risk') {
    recommendations.push('Cooling & air circulation recommended to bring apparent temperature into comfortable range.');
  } else if (comfort.comfortStatus === 'Optimal Comfort') {
    recommendations.push('Thermal and moisture parameters are well-balanced for working and living.');
  }

  if (moldRisk.riskLevel === 'HIGH' || moldRisk.riskLevel === 'CRITICAL') {
    recommendations.push(moldRisk.recommendation);
  }

  if (energyAlert) {
    recommendations.push(energyAlert);
  }

  if (timeToThreshold) {
    recommendations.push(`Proactive Notice: ${timeToThreshold.message}`);
  }

  return {
    comfort,
    moldRisk,
    forecast: {
      currentTempC: currentTemp,
      currentHumidity,
      tempTrend,
      tempVelocityPerHour,
      humidityTrend,
      humidityVelocityPerHour,
      forecast1h: {
        temperatureC: forecast1hTemp,
        humidityPercent: forecast1hHum,
      },
      forecast3h: {
        temperatureC: forecast3hTemp,
        humidityPercent: forecast3hHum,
      },
      timeToThreshold,
    },
    occupancy: {
      currentPresence: isOccupiedLive ? 'Someone in the room' : 'Room Empty',
      isOccupied: isOccupiedLive,
      totalVisitsToday,
      peakHourLabel,
      hourlyDistribution,
    },
    energy: {
      illuminatedHours,
      occupiedIlluminatedHours,
      wastedLightingHours,
      efficiencyScore,
      alertMessage: energyAlert,
    },
    smartRecommendations: recommendations,
  };
}
