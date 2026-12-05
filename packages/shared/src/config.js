export const RABBITMQ_CONFIG = {
  exchange: 'iot.events',
  exchangeType: 'topic',
  queues: {
    readings: 'sensor.readings.queue',
    notificationsAlerts: 'notifications.alerts.queue',
    notificationsReadings: 'notifications.readings.queue'
  },
  routingKeys: {
    readingReceived: 'sensor.reading.received',
    readingProcessed: 'sensor.reading.processed',
    alertTriggered: 'sensor.alert.triggered'
  }
};

export function getEnv(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    return fallback;
  }
  return value;
}

export function getNumberEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}
