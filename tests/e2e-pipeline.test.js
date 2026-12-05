import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createSensorApiApp } from '../services/sensor-api/src/app.js';
import { createReadingProcessor } from '../services/monitor-worker/src/processor.js';
import { createNotificationServer } from '../services/notification-service/src/server.js';
import { createInMemoryRepository } from './helpers.js';

describe('End-to-end IoT monitoring pipeline (API -> Queue -> Worker -> Notifier -> WS Client)', () => {
  let apiServer;
  let notifier;
  let wsClient;

  afterEach(async () => {
    if (wsClient && wsClient.readyState === WebSocket.OPEN) {
      wsClient.close();
    }
    if (notifier) {
      notifier.wss.close();
      await new Promise((resolve) => notifier.server.close(resolve));
      notifier = null;
    }
    if (apiServer) {
      await new Promise((resolve) => apiServer.close(resolve));
      apiServer = null;
    }
  });

  it('processes normal and alert readings and delivers realtime alert via WebSocket', async () => {
    const repo = createInMemoryRepository();
    notifier = createNotificationServer();
    await new Promise((resolve) => notifier.server.listen(0, resolve));
    const wsPort = notifier.server.address().port;

    const worker = createReadingProcessor({
      repo,
      publishProcessed: async (evt) => notifier.handleReadingEvent(evt),
      publishAlert: async (evt) => notifier.handleAlertEvent(evt),
      logger: { warn: () => {}, error: () => {} }
    });

    const app = createSensorApiApp({
      repo,
      publishReading: async (evt) => {
        await worker(evt);
      }
    });
    apiServer = app.listen(0);
    await new Promise((resolve) => apiServer.once('listening', resolve));
    const apiPort = apiServer.address().port;
    const baseUrl = `http://127.0.0.1:${apiPort}`;

    // Connect Dashboard WS Client
    const receivedMessages = [];
    wsClient = new WebSocket(`ws://127.0.0.1:${wsPort}`);
    await new Promise((resolve) => wsClient.once('open', resolve));
    wsClient.on('message', (raw) => {
      receivedMessages.push(JSON.parse(raw.toString('utf8')));
    });

    // Register sensor
    await fetch(`${baseUrl}/sensors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'GAS-01',
        name: 'Khí Gas Xưởng 1',
        type: 'gas',
        unit: 'ppm',
        threshold: 300
      })
    });

    // Send normal reading
    await fetch(`${baseUrl}/sensors/GAS-01/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 120, recordedAt: '2026-12-05T08:00:00Z' })
    });

    // Send threshold-breaching reading
    await fetch(`${baseUrl}/sensors/GAS-01/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 420, recordedAt: '2026-12-05T08:01:00Z' })
    });

    await new Promise((r) => setTimeout(r, 100));

    const alertMsgs = receivedMessages.filter((m) => m.type === 'alert');
    const readingMsgs = receivedMessages.filter((m) => m.type === 'reading');

    assert.equal(readingMsgs.length, 2);
    assert.equal(alertMsgs.length, 1);
    assert.equal(alertMsgs[0].data.sensorId, 'GAS-01');
    assert.equal(alertMsgs[0].data.value, 420);
    assert.equal(alertMsgs[0].data.alertStatus, 'ALERT');

    // Verify API reflects persisted latest reading and alert
    const latestRes = await fetch(`${baseUrl}/sensors/GAS-01/readings/latest`);
    const latest = await latestRes.json();
    assert.equal(latest.value, 420);
    assert.equal(latest.alertStatus, 'ALERT');

    const alertsRes = await fetch(`${baseUrl}/alerts`);
    const alertsBody = await alertsRes.json();
    assert.equal(alertsBody.count, 1);
  });
});
