import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

export function createDbPool(connectionString) {
  return new Pool({ connectionString });
}

export async function initSchema(pool, maxRetries = 15, delayMs = 2000) {
  const ddl = `
    CREATE TABLE IF NOT EXISTS sensors (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      type VARCHAR(80) NOT NULL,
      unit VARCHAR(32) NOT NULL,
      location VARCHAR(150) DEFAULT '',
      threshold DOUBLE PRECISION NOT NULL,
      min_threshold DOUBLE PRECISION NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sensor_readings (
      id BIGSERIAL PRIMARY KEY,
      sensor_id VARCHAR(64) NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
      value DOUBLE PRECISION NOT NULL,
      threshold DOUBLE PRECISION NOT NULL,
      min_threshold DOUBLE PRECISION NULL,
      alert_status VARCHAR(16) NOT NULL CHECK (alert_status IN ('NORMAL', 'ALERT')),
      alert_reason TEXT NULL,
      recorded_at TIMESTAMPTZ NOT NULL,
      processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_readings_sensor_time
      ON sensor_readings (sensor_id, recorded_at DESC);

    CREATE INDEX IF NOT EXISTS idx_readings_alert_status
      ON sensor_readings (alert_status, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS alerts (
      id BIGSERIAL PRIMARY KEY,
      sensor_id VARCHAR(64) NOT NULL REFERENCES sensors(id) ON DELETE CASCADE,
      reading_id BIGINT NULL REFERENCES sensor_readings(id) ON DELETE SET NULL,
      sensor_name VARCHAR(150) NOT NULL,
      value DOUBLE PRECISION NOT NULL,
      threshold DOUBLE PRECISION NOT NULL,
      min_threshold DOUBLE PRECISION NULL,
      alert_status VARCHAR(16) NOT NULL DEFAULT 'ALERT',
      message TEXT NOT NULL,
      recorded_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_alerts_created_at
      ON alerts (created_at DESC);
  `;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await pool.query(ddl);
      return;
    } catch (err) {
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

function mapSensorRow(row) {
  if (!row) return null;
  const sensor = {
    id: row.id,
    name: row.name,
    type: row.type,
    unit: row.unit,
    location: row.location || '',
    threshold: Number(row.threshold),
    minThreshold: row.min_threshold !== null && row.min_threshold !== undefined ? Number(row.min_threshold) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };

  if (row.latest_reading_id !== undefined && row.latest_reading_id !== null) {
    sensor.latestReading = {
      id: Number(row.latest_reading_id),
      sensorId: row.id,
      value: Number(row.latest_value),
      threshold: Number(row.latest_threshold),
      minThreshold:
        row.latest_min_threshold !== null && row.latest_min_threshold !== undefined
          ? Number(row.latest_min_threshold)
          : null,
      alertStatus: row.latest_alert_status,
      alertReason: row.latest_alert_reason || null,
      recordedAt: row.latest_recorded_at,
      processedAt: row.latest_processed_at
    };
  } else if ('latest_reading_id' in row) {
    sensor.latestReading = null;
  }

  return sensor;
}

function mapReadingRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    sensorId: row.sensor_id,
    sensorName: row.sensor_name,
    sensorType: row.sensor_type,
    unit: row.unit,
    value: Number(row.value),
    threshold: Number(row.threshold),
    minThreshold: row.min_threshold !== null && row.min_threshold !== undefined ? Number(row.min_threshold) : null,
    alertStatus: row.alert_status,
    alertReason: row.alert_reason || null,
    recordedAt: row.recorded_at,
    processedAt: row.processed_at
  };
}

function mapAlertRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    sensorId: row.sensor_id,
    readingId: row.reading_id ? Number(row.reading_id) : null,
    sensorName: row.sensor_name,
    value: Number(row.value),
    threshold: Number(row.threshold),
    minThreshold: row.min_threshold !== null && row.min_threshold !== undefined ? Number(row.min_threshold) : null,
    alertStatus: row.alert_status,
    message: row.message,
    recordedAt: row.recorded_at,
    createdAt: row.created_at
  };
}

export function createSensorRepository(pool) {
  return {
    async createOrUpdateSensor({ id, name, type, unit, location = '', threshold, minThreshold = null }) {
      const sensorId = id || `sensor-${crypto.randomUUID().slice(0, 8)}`;
      const { rows } = await pool.query(
        `
          INSERT INTO sensors (id, name, type, unit, location, threshold, min_threshold)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            type = EXCLUDED.type,
            unit = EXCLUDED.unit,
            location = EXCLUDED.location,
            threshold = EXCLUDED.threshold,
            min_threshold = EXCLUDED.min_threshold,
            updated_at = NOW()
          RETURNING *
        `,
        [sensorId, name, type, unit, location, threshold, minThreshold]
      );
      return mapSensorRow(rows[0]);
    },

    async updateSensorThreshold(id, { threshold, minThreshold }) {
      const { rows } = await pool.query(
        `
          UPDATE sensors
          SET threshold = COALESCE($2, threshold),
              min_threshold = $3,
              updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `,
        [id, threshold ?? null, minThreshold === undefined ? null : minThreshold]
      );
      return mapSensorRow(rows[0]);
    },

    async listSensors() {
      const { rows } = await pool.query(`
        SELECT s.*,
               r.id AS latest_reading_id,
               r.value AS latest_value,
               r.threshold AS latest_threshold,
               r.min_threshold AS latest_min_threshold,
               r.alert_status AS latest_alert_status,
               r.alert_reason AS latest_alert_reason,
               r.recorded_at AS latest_recorded_at,
               r.processed_at AS latest_processed_at
        FROM sensors s
        LEFT JOIN LATERAL (
          SELECT id, value, threshold, min_threshold, alert_status, alert_reason, recorded_at, processed_at
          FROM sensor_readings
          WHERE sensor_id = s.id
          ORDER BY recorded_at DESC, id DESC
          LIMIT 1
        ) r ON TRUE
        ORDER BY s.created_at ASC
      `);
      return rows.map(mapSensorRow);
    },

    async getSensorById(id) {
      const { rows } = await pool.query('SELECT * FROM sensors WHERE id = $1', [id]);
      return mapSensorRow(rows[0]);
    },

    async saveReadingAndAlert({
      sensorId,
      sensorName,
      value,
      threshold,
      minThreshold = null,
      alertStatus,
      alertReason = null,
      recordedAt
    }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const readingRes = await client.query(
          `
            INSERT INTO sensor_readings (sensor_id, value, threshold, min_threshold, alert_status, alert_reason, recorded_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
          `,
          [sensorId, value, threshold, minThreshold, alertStatus, alertReason, recordedAt]
        );
        const readingRow = readingRes.rows[0];

        let alertRow = null;
        if (alertStatus === 'ALERT') {
          const message = alertReason || `Cảm biến ${sensorName} vượt ngưỡng (${value} vs ${threshold})`;
          const alertRes = await client.query(
            `
              INSERT INTO alerts (sensor_id, reading_id, sensor_name, value, threshold, min_threshold, alert_status, message, recorded_at)
              VALUES ($1, $2, $3, $4, $5, $6, 'ALERT', $7, $8)
              RETURNING *
            `,
            [sensorId, readingRow.id, sensorName, value, threshold, minThreshold, message, recordedAt]
          );
          alertRow = alertRes.rows[0];
        }

        await client.query('COMMIT');
        return {
          reading: mapReadingRow(readingRow),
          alert: mapAlertRow(alertRow)
        };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async getLatestReading(sensorId) {
      const { rows } = await pool.query(
        `
          SELECT r.*, s.name AS sensor_name, s.type AS sensor_type, s.unit
          FROM sensor_readings r
          JOIN sensors s ON s.id = r.sensor_id
          WHERE r.sensor_id = $1
          ORDER BY r.recorded_at DESC, r.id DESC
          LIMIT 1
        `,
        [sensorId]
      );
      return mapReadingRow(rows[0]);
    },

    async getReadingsHistory(sensorId, { from = null, to = null, limit = 100, alertOnly = false } = {}) {
      const conditions = ['r.sensor_id = $1'];
      const params = [sensorId];

      if (from) {
        params.push(from);
        conditions.push(`r.recorded_at >= $${params.length}`);
      }
      if (to) {
        params.push(to);
        conditions.push(`r.recorded_at <= $${params.length}`);
      }
      if (alertOnly) {
        conditions.push(`r.alert_status = 'ALERT'`);
      }

      params.push(limit);
      const { rows } = await pool.query(
        `
          SELECT r.*, s.name AS sensor_name, s.type AS sensor_type, s.unit
          FROM sensor_readings r
          JOIN sensors s ON s.id = r.sensor_id
          WHERE ${conditions.join(' AND ')}
          ORDER BY r.recorded_at DESC, r.id DESC
          LIMIT $${params.length}
        `,
        params
      );
      return rows.map(mapReadingRow);
    },

    async getRecentAlerts(limit = 50) {
      const { rows } = await pool.query(
        `
          SELECT a.*, s.unit, s.type AS sensor_type
          FROM alerts a
          LEFT JOIN sensors s ON s.id = a.sensor_id
          ORDER BY a.created_at DESC, a.id DESC
          LIMIT $1
        `,
        [limit]
      );
      return rows.map((r) => ({
        ...mapAlertRow(r),
        unit: r.unit || '',
        sensorType: r.sensor_type || ''
      }));
    }
  };
}
