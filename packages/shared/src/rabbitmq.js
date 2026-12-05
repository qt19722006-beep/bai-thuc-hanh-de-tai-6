import amqp from 'amqplib';
import { RABBITMQ_CONFIG } from './config.js';

export async function connectRabbitMQ(url, { maxRetries = 20, delayMs = 2500, logger = console } = {}) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const connection = await amqp.connect(url);
      const channel = await connection.createChannel();
      await channel.assertExchange(RABBITMQ_CONFIG.exchange, RABBITMQ_CONFIG.exchangeType, {
        durable: true
      });
      return { connection, channel };
    } catch (err) {
      logger.warn(`[RabbitMQ] Connection attempt ${attempt}/${maxRetries} failed: ${err.message}`);
      if (attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

export function publishEvent(channel, routingKey, payload) {
  const buffer = Buffer.from(JSON.stringify(payload));
  return channel.publish(RABBITMQ_CONFIG.exchange, routingKey, buffer, {
    persistent: true,
    contentType: 'application/json',
    timestamp: Date.now()
  });
}

export async function subscribeQueue(channel, queueName, routingKey, handler, { prefetch = 20 } = {}) {
  await channel.assertQueue(queueName, { durable: true });
  await channel.bindQueue(queueName, RABBITMQ_CONFIG.exchange, routingKey);
  await channel.prefetch(prefetch);

  await channel.consume(queueName, async (msg) => {
    if (!msg) return;
    try {
      const payload = JSON.parse(msg.content.toString('utf8'));
      await handler(payload, msg);
      channel.ack(msg);
    } catch (err) {
      console.error(`[RabbitMQ] Error processing message on ${queueName}:`, err);
      // Do not requeue malformed JSON indefinitely; requeue transient errors once if not already redelivered
      const shouldRequeue = !(err instanceof SyntaxError) && !msg.fields.redelivered;
      channel.nack(msg, false, shouldRequeue);
    }
  });
}
