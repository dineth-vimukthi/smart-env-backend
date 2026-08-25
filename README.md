# Smart Environment Monitoring and Management System Backend

Production-oriented Node.js/TypeScript backend for a university IoT system. An ESP32 reads a DHT22, LDR, and PIR sensor, performs edge status calculation, and publishes over MQTT/TLS. This service independently validates and evaluates readings, stores them through Prisma in Neon PostgreSQL, manages alerts/settings, and exposes a REST API to a Next.js frontend.

## Architecture and hardware

```text
DHT22 + LDR + PIR → ESP32 → HiveMQ Cloud → Render backend
                                            ↓
                                      Prisma → Neon
                                            ↓
                                      REST → Vercel
```

- DHT22: temperature and humidity
- LDR: ambient light level
- PIR: motion presence and cumulative motion count
- ESP32: sampling, edge processing, Wi-Fi, MQTT telemetry/status/configuration

## Installation and environment

Requires Node.js 20–24 and npm. Deployments are pinned to Node.js 22.22.0 with `.node-version`.

```bash
npm install
copy .env.example .env
```

Configure:

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | Runtime mode and HTTP port |
| `DATABASE_URL` | Neon pooled PostgreSQL URL, including TLS parameters |
| `FRONTEND_URL` | Allowed CORS origin; comma-separate multiple origins |
| `MQTT_BROKER_URL` | HiveMQ TLS URL, normally `mqtts://host:8883` |
| `MQTT_USERNAME`, `MQTT_PASSWORD`, `MQTT_CLIENT_ID` | HiveMQ credentials and backend client prefix |
| `MQTT_TELEMETRY_TOPIC`, `MQTT_STATUS_TOPIC`, `MQTT_CONFIG_ACK_TOPIC` | Backend wildcard subscriptions |
| `MQTT_TOPIC_PREFIX` | Root used to build device topics |
| `DEVICE_OFFLINE_TIMEOUT_SECONDS` | Maximum silence before server-side offline detection |
| `DEFAULT_*` | Thresholds and sampling/publishing intervals for new devices |

Startup fails with readable validation errors if required values are absent or inconsistent. Never commit `.env`.

## Neon and Prisma

Create a Neon project and place its pooled, Prisma-compatible PostgreSQL connection string in `DATABASE_URL`. Pooling is recommended for Render; Prisma is a process-wide singleton rather than one client per request.

```bash
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
npm run prisma:studio
```

The seed is repeatable and creates `ESP32_01` plus its settings. Production uses `npx prisma migrate deploy`, never `migrate dev`.

## HiveMQ Cloud

Create a HiveMQ Cloud cluster and MQTT credentials, enable TLS port 8883, and configure the three MQTT environment values. The credential must be permitted to read telemetry/status/ack topics and publish configuration topics.

| Topic | Direction |
|---|---|
| `smart-environment/{deviceId}/telemetry` | ESP32 → backend |
| `smart-environment/{deviceId}/status` | ESP32 → backend (retained/LWT supported) |
| `smart-environment/{deviceId}/config` | Backend → ESP32 (QoS 1, retained) |
| `smart-environment/{deviceId}/config/ack` | ESP32 → backend |

## Development and simulation

```bash
npm run dev
npm run mqtt:simulate
npm run mqtt:simulate:once
npm run mqtt:simulate:alert
```

The normal simulator publishes drifting readings every five seconds. Once mode publishes once and exits. Alert mode cycles through repeated high temperature, high humidity, low light, and recovery so duplicate prevention and automatic resolution can be observed. Options can be forwarded, for example:

```bash
npm run mqtt:simulate -- --device ESP32_02 --interval 3000
```

The simulator always connects to HiveMQ; it never accesses Prisma or Neon directly. It publishes retained ONLINE/OFFLINE states and configures an OFFLINE Last Will.

## REST API

All application routes use `/api/v1` and return consistent success/failure envelopes.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Database and MQTT readiness without secrets |
| GET | `/api/v1/dashboard/summary?deviceId=` | Dashboard device, reading, and active alerts |
| GET | `/api/v1/devices?page=&limit=` | Paginated devices |
| GET | `/api/v1/devices/:deviceId` | Device, latest reading, settings, active count |
| GET | `/api/v1/devices/:deviceId/readings/latest` | Latest reading or `null` |
| GET | `/api/v1/devices/:deviceId/readings` | History by `range`, or `from`/`to`, with pagination |
| POST | `/api/v1/devices/:deviceId/readings` | Development-only shared ingestion path |
| GET | `/api/v1/devices/:deviceId/analytics?range=24h` | Database-calculated aggregates |
| GET | `/api/v1/devices/:deviceId/charts/environment?range=24h` | Downsampled chart points |
| GET | `/api/v1/alerts` | Filter by device, status, type, severity, page, limit |
| GET | `/api/v1/devices/:deviceId/alerts` | Device alerts |
| PATCH | `/api/v1/alerts/:id/resolve` | Idempotently resolve an alert |
| GET | `/api/v1/devices/:deviceId/settings` | Current thresholds and intervals |
| PUT | `/api/v1/devices/:deviceId/settings` | Save settings and publish MQTT config |

Ranges are `1h`, `24h`, `7d`, and `30d` where applicable. Pages are capped at 100 rows. Chart buckets are respectively 1 minute, 5 minutes, 1 hour, and 6 hours.

This v1 has no user authentication. CORS is not authorization; add authenticated administrator roles before exposing mutation routes outside the controlled university deployment.

## MQTT payloads

Telemetry:

```json
{"device_id":"ESP32_01","temperature":29.6,"humidity":67.2,"light":720,"motion":true,"motion_count":5,"temperature_status":"NORMAL","humidity_status":"NORMAL","light_status":"NORMAL","wifi_signal":-48,"timestamp":"2026-08-24T16:00:00.000Z"}
```

Status and configuration acknowledgement:

```json
{"device_id":"ESP32_01","status":"ONLINE","timestamp":"2026-08-24T16:00:00.000Z"}
{"device_id":"ESP32_01","success":true,"timestamp":"2026-08-24T16:00:01.000Z"}
```

Configuration:

```json
{"high_temperature":31,"low_temperature":18,"high_humidity":75,"low_humidity":30,"low_light":500,"high_light":3000,"sampling_interval_seconds":2,"publish_interval_seconds":10}
```

Backend-calculated statuses override edge status fields. Alert equality is normal; only strictly outside a threshold alerts. Motion analytics uses deltas between cumulative counts and treats a lower count as a reboot/reset, avoiding cumulative overcounting.

## Production and Render

```bash
npm run build
npm start
```

Render settings (also represented by `render.yaml`):

- Build: `npm ci --include=dev && npx prisma generate && npx prisma migrate deploy && npm run build`
- Start: `npm start`
- Health check: `/health`
- Set every required environment variable from `.env.example`; set `FRONTEND_URL` to the Vercel origin.
- If the service was created manually in the Render dashboard, dashboard commands override `render.yaml`. Copy the build/start commands above into **Settings**, set `NODE_VERSION=22.22.0`, and leave **Root Directory** empty when this repository contains the backend at its root.

`npm start` has a `prestart` safeguard that compiles TypeScript before launching `dist/server.js`. The build command still compiles during the build phase so deployment failures are detected before Render replaces the running instance.

The service listens on `0.0.0.0`, maintains one reconnecting MQTT client, checks stale devices every 30 seconds, and gracefully closes HTTP, MQTT, and Prisma on SIGINT/SIGTERM.

## End-to-end verification

1. Configure Neon and HiveMQ, deploy migrations, and seed.
2. Run `npm run dev`; confirm database, HTTP, MQTT, and subscription logs.
3. In another terminal run `npm run mqtt:simulate:once`.
4. Call `GET /api/v1/devices/ESP32_01/readings/latest` and inspect Neon/Prisma Studio.
5. Run `npm run mqtt:simulate:alert`; call `GET /api/v1/alerts?status=ACTIVE` during abnormal samples and again after recovery.
6. PUT settings and verify the returned `delivery.status` and the retained config message received by the ESP32/client.

This proves the intended path: Simulator → HiveMQ → backend validation → Prisma → Neon → alerts/analytics → REST API.
