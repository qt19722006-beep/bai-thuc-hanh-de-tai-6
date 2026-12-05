import {
  RABBITMQ_CONFIG,
  connectRabbitMQ,
  getEnv,
  getNumberEnv,
  subscribeQueue
} from '@iot/shared';
import { createNotificationServer } from './server.js';

async function bootstrap() {
  const port = getNumberEnv('NOTIFICATION_PORT', 4001);
  const rabbitmqUrl = getEnv('RABBITMQ_URL', 'amqp://iot_user:iot_password@localhost:5672');

  const notifier = createNotificationServer();
  const { connection, channel } = await connectRabbitMQ(rabbitmqUrl);

  await subscribeQueue(
    channel,
    RABBITMQ_CONFIG.queues.notificationsAlerts,
    RABBITMQ_CONFIG.routingKeys.alertTriggered,
    async (payload) => {
      notifier.handleAlertEvent(payload);
    }
  );

  await subscribeQueue(
    channel,
    RABBITMQ_CONFIG.queues.notificationsReadings,
    RABBITMQ_CONFIG.routingKeys.readingProcessed,
    async (payload) => {
      notifier.handleReadingEvent(payload);
    }
  );

  notifier.server.listen(port, () => {
    console.log(`[notification-service] HTTP & WebSocket listening on ws://0.0.0.0:${port}`);
  });

  const shutdown = async () => {
    notifier.wss.close();
    notifier.server.close();
    await channel.close().catch(() => {});
    await connection.close().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[notification-service] Failed to start:', err);
  process.exit(1);
});
