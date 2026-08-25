import { DeviceStatus, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  await prisma.device.upsert({
    where: { deviceId: 'ESP32_01' },
    update: {},
    create: {
      deviceId: 'ESP32_01',
      name: 'Smart Environment Node 01',
      location: 'Demo Room',
      description: 'Main environmental monitoring device',
      status: DeviceStatus.UNKNOWN,
    },
  });
  await prisma.deviceSetting.upsert({
    where: { deviceId: 'ESP32_01' },
    update: {},
    create: { deviceId: 'ESP32_01' },
  });
  console.log('Seed completed for ESP32_01');
}

main().catch((error: unknown) => {
  console.error('Seed failed', error);
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
