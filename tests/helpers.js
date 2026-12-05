export function createInMemoryRepository() {
  const sensors = new Map();
  const readings = [];
  const alerts = [];
  let seqReading = 1;
  let seqAlert = 1;

  return {
    async createOrUpdateSensor({ id, name, type, unit, location = '', threshold, minThreshold = null }) {
      const sensorId = id || `sensor-${sensors.size + 1}`;
      const existing = sensors.get(sensorId);
      const now = new Date().toISOString();
      const sensor = {
        id: sensorId,
        name,
        type,
        unit,
        location,
        threshold,
        minThreshold,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now
      };
      sensors.set(sensorId, sensor);
      return sensor;
    },

    async updateSensorThreshold(id, { threshold, minThreshold }) {
      const existing = sensors.get(id);
      if (!existing) return null;
      existing.threshold = threshold ?? existing.threshold;
      existing.minThreshold = minThreshold === undefined ? existing.minThreshold : minThreshold;
      existing.updatedAt = new Date().toISOString();
      return existing;
    },

    async listSensors() {
      return [...sensors.values()].map((s) => {
        const sensorReadings = readings
          .filter((r) => r.sensorId === s.id)
          .sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt) || b.id - a.id);
        return {
          ...s,
          latestReading: sensorReadings[0] || null
        };
      });
    },

    async getSensorById(id) {
      return sensors.get(id) || null;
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
      const sensor = sensors.get(sensorId);
      const reading = {
        id: seqReading++,
        sensorId,
        sensorName,
        sensorType: sensor?.type || '',
        unit: sensor?.unit || '',
        value,
        threshold,
        minThreshold,
        alertStatus,
        alertReason,
        recordedAt,
        processedAt: new Date().toISOString()
      };
      readings.push(reading);

      let alert = null;
      if (alertStatus === 'ALERT') {
        alert = {
          id: seqAlert++,
          sensorId,
          readingId: reading.id,
          sensorName,
          value,
          threshold,
          minThreshold,
          alertStatus: 'ALERT',
          message: alertReason || `Cảm biến ${sensorName} vượt ngưỡng`,
          recordedAt,
          createdAt: new Date().toISOString()
        };
        alerts.unshift(alert);
      }

      return { reading, alert };
    },

    async getLatestReading(sensorId) {
      const items = readings
        .filter((r) => r.sensorId === sensorId)
        .sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt) || b.id - a.id);
      return items[0] || null;
    },

    async getReadingsHistory(sensorId, { from = null, to = null, limit = 100, alertOnly = false } = {}) {
      return readings
        .filter((r) => {
          if (r.sensorId !== sensorId) return false;
          if (from && new Date(r.recordedAt) < new Date(from)) return false;
          if (to && new Date(r.recordedAt) > new Date(to)) return false;
          if (alertOnly && r.alertStatus !== 'ALERT') return false;
          return true;
        })
        .sort((a, b) => new Date(b.recordedAt) - new Date(a.recordedAt) || b.id - a.id)
        .slice(0, limit);
    },

    async getRecentAlerts(limit = 50) {
      return alerts.slice(0, limit);
    }
  };
}
