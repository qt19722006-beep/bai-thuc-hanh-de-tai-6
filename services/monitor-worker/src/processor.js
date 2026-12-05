import { evaluateThreshold } from '@iot/shared';

/**
 * Create a message processor for Monitor Worker.
 * Evaluates incoming sensor readings against configured thresholds,
 * persists readings & alerts to DB, and emits downstream events.
 */
export function createReadingProcessor({ repo, publishProcessed, publishAlert, logger = console }) {
  return async function processReadingMessage(payload) {
    const { sensorId, value, recordedAt } = payload;

    const sensor = await repo.getSensorById(sensorId);
    if (!sensor) {
      logger.warn(`[monitor-worker] Ignoring reading for unknown sensor '${sensorId}'`);
      return null;
    }

    const numericValue = Number(value);
    const evaluation = evaluateThreshold({
      value: numericValue,
      threshold: sensor.threshold,
      minThreshold: sensor.minThreshold,
      unit: sensor.unit
    });

    const { reading, alert } = await repo.saveReadingAndAlert({
      sensorId: sensor.id,
      sensorName: sensor.name,
      value: numericValue,
      threshold: sensor.threshold,
      minThreshold: sensor.minThreshold,
      alertStatus: evaluation.alertStatus,
      alertReason: evaluation.reason,
      recordedAt: recordedAt || new Date().toISOString()
    });

    const processedEvent = {
      ...reading,
      sensorName: sensor.name,
      sensorType: sensor.type,
      unit: sensor.unit,
      location: sensor.location
    };

    await publishProcessed(processedEvent);

    if (evaluation.breached && alert) {
      const alertEvent = {
        ...alert,
        sensorType: sensor.type,
        unit: sensor.unit,
        location: sensor.location,
        direction: evaluation.direction
      };
      await publishAlert(alertEvent);
      logger.warn(
        `[monitor-worker] ALERT triggered for ${sensor.id} (${sensor.name}): ${evaluation.reason}`
      );
    }

    return { reading: processedEvent, alert };
  };
}
