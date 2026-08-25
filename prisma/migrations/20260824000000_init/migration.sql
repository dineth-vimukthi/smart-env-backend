CREATE TYPE "DeviceStatus" AS ENUM ('ONLINE', 'OFFLINE', 'UNKNOWN');
CREATE TYPE "EnvironmentStatus" AS ENUM ('LOW', 'NORMAL', 'HIGH');
CREATE TYPE "LightStatus" AS ENUM ('DARK', 'NORMAL', 'BRIGHT');
CREATE TYPE "AlertType" AS ENUM ('HIGH_TEMPERATURE', 'LOW_TEMPERATURE', 'HIGH_HUMIDITY', 'LOW_HUMIDITY', 'LOW_LIGHT', 'HIGH_LIGHT', 'DEVICE_OFFLINE');
CREATE TYPE "AlertSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');
CREATE TYPE "AlertStatus" AS ENUM ('ACTIVE', 'RESOLVED');

CREATE TABLE "Device" (
  "id" UUID NOT NULL, "deviceId" VARCHAR(100) NOT NULL, "name" VARCHAR(200) NOT NULL,
  "location" VARCHAR(200), "description" TEXT, "status" "DeviceStatus" NOT NULL DEFAULT 'UNKNOWN',
  "lastSeenAt" TIMESTAMP(3), "firmwareVersion" VARCHAR(100), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "SensorReading" (
  "id" UUID NOT NULL, "deviceId" VARCHAR(100) NOT NULL, "temperature" DECIMAL(6,2) NOT NULL,
  "humidity" DECIMAL(5,2) NOT NULL, "light" DECIMAL(12,2) NOT NULL, "motion" BOOLEAN NOT NULL,
  "motionCount" INTEGER NOT NULL, "temperatureStatus" "EnvironmentStatus" NOT NULL,
  "humidityStatus" "EnvironmentStatus" NOT NULL, "lightStatus" "LightStatus" NOT NULL,
  "wifiSignal" INTEGER NOT NULL, "recordedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "SensorReading_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Alert" (
  "id" UUID NOT NULL, "deviceId" VARCHAR(100) NOT NULL, "readingId" UUID, "type" "AlertType" NOT NULL,
  "severity" "AlertSeverity" NOT NULL, "message" TEXT NOT NULL, "value" DECIMAL(12,2),
  "threshold" DECIMAL(12,2), "status" "AlertStatus" NOT NULL DEFAULT 'ACTIVE',
  "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DeviceSetting" (
  "id" UUID NOT NULL, "deviceId" VARCHAR(100) NOT NULL, "highTemperature" DECIMAL(6,2) NOT NULL DEFAULT 30,
  "lowTemperature" DECIMAL(6,2) NOT NULL DEFAULT 18, "highHumidity" DECIMAL(5,2) NOT NULL DEFAULT 75,
  "lowHumidity" DECIMAL(5,2) NOT NULL DEFAULT 30, "lowLight" DECIMAL(12,2) NOT NULL DEFAULT 500,
  "highLight" DECIMAL(12,2) NOT NULL DEFAULT 3000, "samplingIntervalSeconds" INTEGER NOT NULL DEFAULT 2,
  "publishIntervalSeconds" INTEGER NOT NULL DEFAULT 10, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "DeviceSetting_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Device_deviceId_key" ON "Device"("deviceId");
CREATE INDEX "SensorReading_deviceId_idx" ON "SensorReading"("deviceId");
CREATE INDEX "SensorReading_recordedAt_idx" ON "SensorReading"("recordedAt");
CREATE INDEX "SensorReading_deviceId_recordedAt_idx" ON "SensorReading"("deviceId", "recordedAt");
CREATE INDEX "Alert_deviceId_idx" ON "Alert"("deviceId");
CREATE INDEX "Alert_status_idx" ON "Alert"("status");
CREATE INDEX "Alert_type_idx" ON "Alert"("type");
CREATE INDEX "Alert_triggeredAt_idx" ON "Alert"("triggeredAt");
CREATE INDEX "Alert_deviceId_status_type_idx" ON "Alert"("deviceId", "status", "type");
CREATE UNIQUE INDEX "Alert_one_active_type_per_device" ON "Alert"("deviceId", "type") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "DeviceSetting_deviceId_key" ON "DeviceSetting"("deviceId");
ALTER TABLE "SensorReading" ADD CONSTRAINT "SensorReading_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("deviceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("deviceId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "SensorReading"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DeviceSetting" ADD CONSTRAINT "DeviceSetting_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("deviceId") ON DELETE CASCADE ON UPDATE CASCADE;
