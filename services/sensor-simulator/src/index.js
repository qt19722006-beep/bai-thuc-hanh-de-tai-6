import { getEnv, getNumberEnv } from '@iot/shared';
import {
  DEFAULT_SENSORS,
  generateReadingValue,
  registerSensors,
  sendReading,
  waitForApi
} from './simulator.js';

async function bootstrap() {
  const apiBaseUrl = getEnv('API_BASE_URL', 'http://localhost:3001');
  const intervalMs = getNumberEnv('SIMULATOR_INTERVAL_MS', 2500);
  const spikeProbability = getNumberEnv('SIMULATOR_SPIKE_PROBABILITY', 0.18);

  console.log(`[sensor-simulator] Connecting to Sensor API at ${apiBaseUrl}...`);
  await waitForApi(apiBaseUrl);
  await registerSensors(apiBaseUrl, DEFAULT_SENSORS);
  console.log(`[sensor-simulator] Registered ${DEFAULT_SENSORS.length} virtual sensors.`);

  let running = true;
  const tick = async () => {
    if (!running) return;
    await Promise.all(
      DEFAULT_SENSORS.map(async (sensor) => {
        const value = generateReadingValue(sensor, spikeProbability);
        try {
          await sendReading(apiBaseUrl, sensor, value);
          const isOver = value > sensor.threshold || (sensor.minThreshold !== null && value < sensor.minThreshold);
          console.log(
            `[sensor-simulator] ${sensor.id} -> ${value} ${sensor.unit}${isOver ? ' [SPIKE > THRESHOLD]' : ''}`
          );
        } catch (err) {
          console.error(`[sensor-simulator] Error sending ${sensor.id}:`, err.message);
        }
      })
    );
  };

  await tick();
  const timer = setInterval(tick, intervalMs);

  const shutdown = () => {
    running = false;
    clearInterval(timer);
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[sensor-simulator] Fatal error:', err);
  process.exit(1);
});
