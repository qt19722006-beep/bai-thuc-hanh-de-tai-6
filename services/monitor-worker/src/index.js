import {
  RABBITMQ_CONFIG,
  connectRabbitMQ,
  createDbPool,
  createSensorRepository,
  getEnv,
  initSchema,
  publishEvent,
  subscribeQueue
} from '@iot/shared';
import { createReadingProcessor } from './processor.js';

async function bootstrap() {
  const databaseUrl = getEnv('DATABASE_URL', 'postgres://iot_user:iot_password@localhost:5432/iot_monitoring');
  const rabbitmqUrl = getEnv('RABBITMQ_URL', 'amqp://iot_user:iot_password@localhost:5672');

  const pool = createDbPool(databaseUrl);
  await initSchema(pool);
  const repo = createSensorRepository(pool);

  const { connection, channel } = await connectRabbitMQ(rabbitmqUrl);

  const processor = createReadingProcessor({
    repo,
    publishProcessed: async (event) => {
      publishEvent(channel, RABBITMQ_CONFIG.routingKeys.readingProcessed, event);
    },
    publishAlert: async (event) => {
      publishEvent(channel, RABBITMQ_CONFIG.routingKeys.alertTriggered, event);
    }
  });

  await subscribeQueue(
    channel,
    RABBITMQ_CONFIG.queues.readings,
    RABBITMQ_CONFIG.routingKeys.readingReceived,
    processor
  );

  console.log('[monitor-worker] Waiting for sensor readings on RabbitMQ...');

  const shutdown = async () => {
    await channel.close().catch(() => {});
    await connection.close().catch(() => {});
    await pool.end().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[monitor-worker] Failed to start:', err);
  process.exit(1);
});
