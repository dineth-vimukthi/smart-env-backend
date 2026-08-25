import type { IClientOptions } from 'mqtt';
import { env } from './env';

export const mqttOptions: IClientOptions = {
  username: env.MQTT_USERNAME,
  password: env.MQTT_PASSWORD,
  clientId: `${env.MQTT_CLIENT_ID}-${process.pid}`,
  clean: true,
  connectTimeout: 15_000,
  reconnectPeriod: 5_000,
  keepalive: 30,
  rejectUnauthorized: true,
  protocolVersion: 4,
};
