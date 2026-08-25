import 'dotenv/config';
import mqtt, { type MqttClient } from 'mqtt';
import { z } from 'zod';

const simulatorEnv = z.object({
  MQTT_BROKER_URL: z.string().url().refine((value) => value.startsWith('mqtts://'), 'must use mqtts://'),
  MQTT_USERNAME: z.string().min(1), MQTT_PASSWORD: z.string().min(1),
  MQTT_TOPIC_PREFIX: z.string().min(1).default('smart-environment'),
  DEFAULT_HIGH_TEMPERATURE: z.coerce.number().default(30), DEFAULT_LOW_TEMPERATURE: z.coerce.number().default(18),
  DEFAULT_HIGH_HUMIDITY: z.coerce.number().default(75), DEFAULT_LOW_HUMIDITY: z.coerce.number().default(30),
  DEFAULT_LOW_LIGHT: z.coerce.number().default(500), DEFAULT_HIGH_LIGHT: z.coerce.number().default(3000),
}).parse(process.env);

interface Options { device: string; interval: number; once: boolean; alert: boolean }
interface SensorState { temperature: number; humidity: number; light: number; wifiSignal: number; motionCount: number }

function parseArgs(args: string[]): Options {
  const options: Options = { device: 'ESP32_02', interval: 5000, once: false, alert: false };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--once') options.once = true;
    else if (arg === '--alert') options.alert = true;
    else if (arg === '--device') options.device = args[++index] ?? '';
    else if (arg === '--interval') options.interval = Number(args[++index]);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(options.device)) throw new Error('Device must contain only letters, numbers, underscores, or hyphens');
  if (!Number.isInteger(options.interval) || options.interval < 250) throw new Error('Interval must be an integer of at least 250 milliseconds');
  return options;
}

const round = (value: number, decimals = 1): number => Number(value.toFixed(decimals));
const clamp = (value: number, minimum: number, maximum: number): number => Math.min(maximum, Math.max(minimum, value));
const drift = (value: number, amount: number, minimum: number, maximum: number): number => clamp(value + (Math.random() - 0.5) * amount, minimum, maximum);
const temperatureStatus = (value: number) => value > simulatorEnv.DEFAULT_HIGH_TEMPERATURE ? 'HIGH' : value < simulatorEnv.DEFAULT_LOW_TEMPERATURE ? 'LOW' : 'NORMAL';
const humidityStatus = (value: number) => value > simulatorEnv.DEFAULT_HIGH_HUMIDITY ? 'HIGH' : value < simulatorEnv.DEFAULT_LOW_HUMIDITY ? 'LOW' : 'NORMAL';
const lightStatus = (value: number) => value >= 1 ? 'BRIGHT' : 'DARK';

function nextNormal(state: SensorState): SensorState {
  return {
    temperature: round(drift(state.temperature, 0.6, 24, 29.5)),
    humidity: round(drift(state.humidity, 1.5, 40, 72)),
    light: Math.random() < 0.6 ? 1 : 0, // Digital LDR: 1 = ON, 0 = OFF
    wifiSignal: Math.round(drift(state.wifiSignal, 4, -85, -35)),
    motionCount: Math.random() < 0.3 ? Math.floor(Math.random() * 4) + 1 : 0,
  };
}

const alertScenarios = [
  { temperature: 34, humidity: 62, light: 900, label: 'high temperature' },
  { temperature: 34.2, humidity: 62, light: 900, label: 'repeated high temperature' },
  { temperature: 28, humidity: 82, light: 900, label: 'high humidity' },
  { temperature: 28, humidity: 62, light: 250, label: 'low light' },
  { temperature: 28, humidity: 62, light: 900, label: 'normal recovery' },
] as const;

const publish = (client: MqttClient, topic: string, payload: unknown, retain = false): Promise<void> => new Promise((resolve, reject) => {
  client.publish(topic, JSON.stringify(payload), { qos: 1, retain }, (error) => error ? reject(error) : resolve());
});

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const prefix = simulatorEnv.MQTT_TOPIC_PREFIX;
  const telemetryTopic = `${prefix}/${options.device}/telemetry`;
  const statusTopic = `${prefix}/${options.device}/status`;
  const statusPayload = (status: 'ONLINE' | 'OFFLINE') => ({ device_id: options.device, status, timestamp: new Date().toISOString() });
  const client = mqtt.connect(simulatorEnv.MQTT_BROKER_URL, {
    username: simulatorEnv.MQTT_USERNAME, password: simulatorEnv.MQTT_PASSWORD,
    clientId: `smart-environment-simulator-${options.device}-${Date.now()}`, clean: true,
    reconnectPeriod: 5000, connectTimeout: 15000, rejectUnauthorized: true,
    will: { topic: statusTopic, payload: Buffer.from(JSON.stringify(statusPayload('OFFLINE'))), qos: 1, retain: true },
  });
  await new Promise<void>((resolve, reject) => { client.once('connect', () => resolve()); client.once('error', reject); });
  console.log(`Connected to HiveMQ\n\nDevice: ${options.device}\nTopic: ${telemetryTopic}\n`);
  await publish(client, statusTopic, statusPayload('ONLINE'), true);

  let state: SensorState = { temperature: 27.5, humidity: 61, light: 900, wifiSignal: -48, motionCount: 0 };
  let scenarioIndex = 0;
  let stopping = false;
  const publishReading = async (): Promise<void> => {
    if (stopping) return;
    let label = 'normal drift';
    if (options.alert) {
      const scenario = alertScenarios[scenarioIndex % alertScenarios.length];
      if (!scenario) return;
      scenarioIndex += 1;
      state = { ...state, temperature: scenario.temperature, humidity: scenario.humidity, light: scenario.light };
      label = scenario.label;
    } else state = nextNormal(state);
    const motion = Math.random() < 0.2;
    if (motion) state.motionCount += 1;
    const payload = {
      device_id: options.device, temperature: state.temperature, humidity: state.humidity, light: state.light,
      motion, motion_count: state.motionCount, temperature_status: temperatureStatus(state.temperature),
      humidity_status: humidityStatus(state.humidity), light_status: lightStatus(state.light),
      wifi_signal: state.wifiSignal, timestamp: new Date().toISOString(),
    };
    console.log(`Publishing: ${telemetryTopic}\nScenario: ${label}\nTemperature: ${payload.temperature} °C\nHumidity: ${payload.humidity} %\nLight: ${payload.light}\nMotion: ${motion ? 'Yes' : 'No'}\nMotion Count: ${payload.motion_count}\nWi-Fi: ${payload.wifi_signal} dBm`);
    await publish(client, telemetryTopic, payload);
    console.log('Published successfully\n');
  };

  let timer: NodeJS.Timeout | undefined;
  const shutdown = async (): Promise<void> => {
    if (stopping) return;
    stopping = true;
    if (timer) clearInterval(timer);
    if (client.connected) await publish(client, statusTopic, statusPayload('OFFLINE'), true).catch(() => undefined);
    await new Promise<void>((resolve, reject) => client.end(false, {}, (error) => error ? reject(error) : resolve()));
    console.log('Simulator disconnected cleanly');
  };
  process.on('SIGINT', () => void shutdown().then(() => process.exit(0)));
  process.on('SIGTERM', () => void shutdown().then(() => process.exit(0)));
  await publishReading();
  if (options.once) { await shutdown(); return; }
  timer = setInterval(() => void publishReading().catch((error: unknown) => console.error('Publish failed:', error instanceof Error ? error.message : error)), options.interval);
}

main().catch((error: unknown) => { console.error('Simulator failed:', error instanceof Error ? error.message : error); process.exit(1); });
