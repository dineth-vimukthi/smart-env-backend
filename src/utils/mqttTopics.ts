import { env } from '../config/env';

const safeDeviceId = (deviceId: string): string => {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(deviceId)) throw new Error('Invalid MQTT device ID');
  return deviceId;
};

export const getTelemetryTopic = (deviceId: string): string => `${env.MQTT_TOPIC_PREFIX}/${safeDeviceId(deviceId)}/telemetry`;
export const getStatusTopic = (deviceId: string): string => `${env.MQTT_TOPIC_PREFIX}/${safeDeviceId(deviceId)}/status`;
export const getConfigTopic = (deviceId: string): string => `${env.MQTT_TOPIC_PREFIX}/${safeDeviceId(deviceId)}/config`;
export const getConfigAckTopic = (deviceId: string): string => `${env.MQTT_TOPIC_PREFIX}/${safeDeviceId(deviceId)}/config/ack`;

export function parseTopic(topic: string): { deviceId: string; kind: 'telemetry' | 'status' | 'configAck' } | null {
  const parts = topic.split('/');
  if (parts[0] !== env.MQTT_TOPIC_PREFIX || !parts[1]) return null;
  const deviceId = parts[1];
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(deviceId)) return null;
  if (parts.length === 3 && parts[2] === 'telemetry') return { deviceId, kind: 'telemetry' };
  if (parts.length === 3 && parts[2] === 'status') return { deviceId, kind: 'status' };
  if (parts.length === 4 && parts[2] === 'config' && parts[3] === 'ack') return { deviceId, kind: 'configAck' };
  return null;
}
