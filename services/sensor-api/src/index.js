import {
  RABBITMQ_CONFIG,
  connectRabbitMQ,
  createDbPool,
  createSensorRepository,
  getEnv,
  getNumberEnv,
  initSchema,
  publishEvent
} from '@iot/shared';
import { createSensorApiApp } from './app.js';

async function bootstrap() {
  const port = getNumberEnv('SENSOR_API_PORT', 3001);
  const databaseUrl = getEnv('DATABASE_URL', 'postgres://iot_user:iot_password@localhost:5432/iot_monitoring');
  const rabbitmqUrl = getEnv('RABBITMQ_URL', 'amqp://iot_user:iot_password@localhost:5672');

  const pool = createDbPool(databaseUrl);
  await initSchema(pool);
  const repo = createSensorRepository(pool);

  const { connection, channel } = await connectRabbitMQ(rabbitmqUrl);
  const publishReading = async (payload) => {
    publishEvent(channel, RABBITMQ_CONFIG.routingKeys.readingReceived, payload);
  };

  const app = createSensorApiApp({ repo, publishReading });
  const server = app.listen(port, () => {
    console.log(`[sensor-api] Listening on http://0.0.0.0:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await channel.close().catch(() => {});
    await connection.close().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[sensor-api] Failed to start:', err);
  process.exit(1);
});
