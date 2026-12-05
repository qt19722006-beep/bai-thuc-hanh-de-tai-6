import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createSensorApiApp } from '../services/sensor-api/src/app.js';
import { createInMemoryRepository } from './helpers.js';

describe('Sensor API endpoints', () => {
  let server;

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      server = null;
    }
  });

  async function startTestServer() {
    const repo = createInMemoryRepository();
    const queuedEvents = [];
    const app = createSensorApiApp({
      repo,
      publishReading: async (evt) => {
        queuedEvents.push(evt);
      }
    });

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    return { baseUrl: `http://127.0.0.1:${port}`, repo, queuedEvents };
  }

  it('registers sensor, queues reading, and serves latest & history endpoints', async () => {
    const { baseUrl, repo, queuedEvents } = await startTestServer();

    // 1. Register sensor
    const createRes = await fetch(`${baseUrl}/sensors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'TEMP-01',
        name: 'Server Room Temp',
        type: 'temperature',
        unit: '°C',
        location: 'Rack A',
        threshold: 35
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.id, 'TEMP-01');

    // 2. Submit reading -> queued
    const readingRes = await fetch(`${baseUrl}/sensors/TEMP-01/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 38.2, recordedAt: '2026-12-05T08:00:00Z' })
    });
    assert.equal(readingRes.status, 202);
    assert.equal(queuedEvents.length, 1);
    assert.equal(queuedEvents[0].sensorId, 'TEMP-01');
    assert.equal(queuedEvents[0].value, 38.2);

    // Simulate worker persistence
    await repo.saveReadingAndAlert({
      sensorId: 'TEMP-01',
      sensorName: 'Server Room Temp',
      value: 26.0,
      threshold: 35,
      alertStatus: 'NORMAL',
      recordedAt: '2026-12-05T07:55:00Z'
    });
    await repo.saveReadingAndAlert({
      sensorId: 'TEMP-01',
      sensorName: 'Server Room Temp',
      value: 38.2,
      threshold: 35,
      alertStatus: 'ALERT',
      alertReason: 'Vượt ngưỡng 35 °C',
      recordedAt: '2026-12-05T08:00:00Z'
    });

    // 3. List sensors
    const listRes = await fetch(`${baseUrl}/sensors`);
    assert.equal(listRes.status, 200);
    const listBody = await listRes.json();
    assert.equal(listBody.count, 1);
    assert.equal(listBody.items[0].latestReading.alertStatus, 'ALERT');

    // 4. Latest reading
    const latestRes = await fetch(`${baseUrl}/sensors/TEMP-01/readings/latest`);
    assert.equal(latestRes.status, 200);
    const latest = await latestRes.json();
    assert.equal(latest.value, 38.2);
    assert.equal(latest.alertStatus, 'ALERT');

    // 5. History range filter
    const histRes = await fetch(
      `${baseUrl}/sensors/TEMP-01/readings?from=2026-12-05T07:58:00Z&to=2026-12-05T08:05:00Z`
    );
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.equal(histBody.count, 1);
    assert.equal(histBody.items[0].value, 38.2);
  });

  it('returns 404 when posting reading for unknown sensor', async () => {
    const { baseUrl } = await startTestServer();
    const res = await fetch(`${baseUrl}/sensors/UNKNOWN/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 10 })
    });
    assert.equal(res.status, 404);
  });
});
