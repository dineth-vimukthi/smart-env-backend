import mqtt, { type MqttClient } from 'mqtt';
import { env } from '../config/env';
import { mqttOptions } from '../config/mqtt';
import { configAckSchema, deviceStatusSchema } from '../validators/status.validator';
import { telemetrySchema } from '../validators/telemetry.validator';
import { errorFields, logger } from '../utils/logger';
import { getConfigTopic, parseTopic } from '../utils/mqttTopics';
import type { ConfigurationDelivery } from '../types/mqtt.types';
import { processTelemetry } from './telemetry.service';
import { updateDeviceStatus } from './device.service';

class MqttService {
  private client: MqttClient | null = null;

  get connected(): boolean { return this.client?.connected ?? false; }

  start(): void {
    if (this.client) return;
    logger.info('Connecting to HiveMQ');
    this.client = mqtt.connect(env.MQTT_BROKER_URL, mqttOptions);
    this.client.on('connect', () => {
      logger.info('HiveMQ connected');
      this.client?.subscribe([env.MQTT_TELEMETRY_TOPIC, env.MQTT_STATUS_TOPIC, env.MQTT_CONFIG_ACK_TOPIC], { qos: 1 }, (error, granted) => {
        if (error) logger.error('MQTT subscription failed', errorFields(error));
        else for (const subscription of granted ?? []) logger.info('MQTT subscription active', { topic: subscription.topic, qos: subscription.qos });
      });
    });
    this.client.on('message', (topic, buffer) => void this.handleMessage(topic, buffer));
    this.client.on('reconnect', () => logger.info('Reconnecting to HiveMQ'));
    this.client.on('offline', () => logger.warn('HiveMQ client offline'));
    this.client.on('close', () => logger.warn('HiveMQ connection closed'));
    this.client.on('error', (error) => logger.error('HiveMQ error', errorFields(error)));
  }

  private async handleMessage(topic: string, buffer: Buffer): Promise<void> {
    const parsedTopic = parseTopic(topic);
    if (!parsedTopic) { logger.warn('Ignored message on unexpected MQTT topic', { topic }); return; }
    let json: unknown;
    try { json = JSON.parse(buffer.toString('utf8')) as unknown; }
    catch (error) { logger.warn('Ignored malformed MQTT JSON', { topic, ...errorFields(error) }); return; }
    try {
      if (parsedTopic.kind === 'telemetry') {
        const parsed = telemetrySchema.parse(json);
        if (parsed.device_id !== parsedTopic.deviceId) throw new Error('Topic and payload device IDs do not match');
        await processTelemetry(parsed);
      } else if (parsedTopic.kind === 'status') {
        const parsed = deviceStatusSchema.parse(json);
        if (parsed.device_id !== parsedTopic.deviceId) throw new Error('Topic and payload device IDs do not match');
        await updateDeviceStatus(parsed.device_id, parsed.status);
      } else {
        const parsed = configAckSchema.parse(json);
        if (parsed.device_id !== parsedTopic.deviceId) throw new Error('Topic and payload device IDs do not match');
        logger.info('Configuration acknowledgement received', { deviceId: parsed.device_id, success: parsed.success, message: parsed.message });
      }
    } catch (error) {
      logger.warn('MQTT message rejected', { topic, ...errorFields(error) });
    }
  }

  async publishConfiguration(deviceId: string, payload: Record<string, number>): Promise<ConfigurationDelivery> {
    const topic = getConfigTopic(deviceId);
    const client = this.client;
    if (!client?.connected) {
      logger.warn('Configuration saved but MQTT is not connected', { deviceId, topic });
      return { status: 'NOT_CONNECTED', topic };
    }
    return new Promise((resolve) => client.publish(topic, JSON.stringify(payload), { qos: 1, retain: true }, (error) => {
      if (error) { logger.error('Configuration MQTT publication failed', { deviceId, ...errorFields(error) }); resolve({ status: 'FAILED', topic, error: error.message }); }
      else { logger.info('Configuration published', { deviceId, topic }); resolve({ status: 'PUBLISHED', topic }); }
    }));
  }

  async stop(): Promise<void> {
    const client = this.client;
    this.client = null;
    if (!client) return;
    await new Promise<void>((resolve) => client.end(false, {}, () => resolve()));
    logger.info('HiveMQ disconnected');
  }
}

export const mqttService = new MqttService();
