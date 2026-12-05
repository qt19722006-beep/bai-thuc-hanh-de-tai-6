import express from 'express';
import cors from 'cors';
import {
  validateSensorPayload,
  validateReadingPayload,
  validateHistoryQuery
} from '@iot/shared';

export function createSensorApiApp({ repo, publishReading, logger = console }) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sensor-api',
      timestamp: new Date().toISOString()
    });
  });

  // 1. Đăng ký thông tin cảm biến
  app.post('/sensors', async (req, res, next) => {
    try {
      const check = validateSensorPayload(req.body);
      if (!check.valid) {
        return res.status(400).json({ error: 'Validation failed', details: check.errors });
      }
      const sensor = await repo.createOrUpdateSensor(check.value);
      return res.status(201).json(sensor);
    } catch (err) {
      return next(err);
    }
  });

  // 2 & 3. Tiếp nhận dữ liệu đo và đưa vào hàng đợi RabbitMQ
  app.post('/sensors/:id/readings', async (req, res, next) => {
    try {
      const sensor = await repo.getSensorById(req.params.id);
      if (!sensor) {
        return res.status(404).json({ error: `Sensor '${req.params.id}' not found` });
      }

      const check = validateReadingPayload(req.body);
      if (!check.valid) {
        return res.status(400).json({ error: 'Validation failed', details: check.errors });
      }

      const eventPayload = {
        sensorId: sensor.id,
        sensorName: sensor.name,
        sensorType: sensor.type,
        unit: sensor.unit,
        location: sensor.location,
        value: check.value.value,
        threshold: sensor.threshold,
        minThreshold: sensor.minThreshold,
        recordedAt: check.value.recordedAt
      };

      await publishReading(eventPayload);

      return res.status(202).json({
        status: 'QUEUED',
        ...eventPayload
      });
    } catch (err) {
      return next(err);
    }
  });

  // Danh sách cảm biến
  app.get('/sensors', async (_req, res, next) => {
    try {
      const items = await repo.listSensors();
      return res.json({ items, count: items.length });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/sensors/:id', async (req, res, next) => {
    try {
      const sensor = await repo.getSensorById(req.params.id);
      if (!sensor) {
        return res.status(404).json({ error: `Sensor '${req.params.id}' not found` });
      }
      return res.json(sensor);
    } catch (err) {
      return next(err);
    }
  });

  app.patch('/sensors/:id', async (req, res, next) => {
    try {
      const existing = await repo.getSensorById(req.params.id);
      if (!existing) {
        return res.status(404).json({ error: `Sensor '${req.params.id}' not found` });
      }
      const threshold = req.body?.threshold !== undefined ? Number(req.body.threshold) : existing.threshold;
      const minThreshold =
        req.body?.minThreshold === null || req.body?.minThreshold === ''
          ? null
          : req.body?.minThreshold !== undefined
            ? Number(req.body.minThreshold)
            : existing.minThreshold;

      if (!Number.isFinite(threshold) || (minThreshold !== null && (!Number.isFinite(minThreshold) || minThreshold >= threshold))) {
        return res.status(400).json({ error: 'Invalid threshold configuration' });
      }

      const updated = await repo.updateSensorThreshold(req.params.id, { threshold, minThreshold });
      return res.json(updated);
    } catch (err) {
      return next(err);
    }
  });

  // 7. Tra cứu dữ liệu gần nhất của từng cảm biến
  app.get('/sensors/:id/readings/latest', async (req, res, next) => {
    try {
      const sensor = await repo.getSensorById(req.params.id);
      if (!sensor) {
        return res.status(404).json({ error: `Sensor '${req.params.id}' not found` });
      }
      const latest = await repo.getLatestReading(req.params.id);
      if (!latest) {
        return res.status(404).json({ error: `No readings found for sensor '${req.params.id}'` });
      }
      return res.json(latest);
    } catch (err) {
      return next(err);
    }
  });

  // 8. Tra cứu lịch sử dữ liệu theo khoảng thời gian
  app.get('/sensors/:id/readings', async (req, res, next) => {
    try {
      const sensor = await repo.getSensorById(req.params.id);
      if (!sensor) {
        return res.status(404).json({ error: `Sensor '${req.params.id}' not found` });
      }
      const queryCheck = validateHistoryQuery(req.query);
      if (!queryCheck.valid) {
        return res.status(400).json({ error: 'Invalid query parameters', details: queryCheck.errors });
      }

      const items = await repo.getReadingsHistory(req.params.id, queryCheck.value);
      return res.json({
        sensorId: sensor.id,
        sensorName: sensor.name,
        unit: sensor.unit,
        count: items.length,
        items
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/alerts', async (req, res, next) => {
    try {
      const rawLimit = Number(req.query.limit || 50);
      const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 200 ? rawLimit : 50;
      const items = await repo.getRecentAlerts(limit);
      return res.json({ items, count: items.length });
    } catch (err) {
      return next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    logger.error('[sensor-api] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
