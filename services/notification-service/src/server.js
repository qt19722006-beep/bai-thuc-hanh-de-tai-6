import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';

export function createNotificationServer({ maxRecentAlerts = 30 } = {}) {
  const app = express();
  app.use(cors());

  const recentAlerts = [];
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  function broadcast(type, data) {
    const message = JSON.stringify({
      type,
      timestamp: new Date().toISOString(),
      data
    });

    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  wss.on('connection', (socket) => {
    socket.send(
      JSON.stringify({
        type: 'welcome',
        timestamp: new Date().toISOString(),
        data: {
          connectedClients: wss.clients.size,
          recentAlerts
        }
      })
    );
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'notification-service',
      connectedClients: wss.clients.size,
      bufferedAlerts: recentAlerts.length,
      timestamp: new Date().toISOString()
    });
  });

  app.get('/recent-alerts', (_req, res) => {
    res.json({ items: recentAlerts, count: recentAlerts.length });
  });

  function handleAlertEvent(alertPayload) {
    recentAlerts.unshift(alertPayload);
    if (recentAlerts.length > maxRecentAlerts) {
      recentAlerts.length = maxRecentAlerts;
    }
    broadcast('alert', alertPayload);
  }

  function handleReadingEvent(readingPayload) {
    broadcast('reading', readingPayload);
  }

  return {
    app,
    server,
    wss,
    handleAlertEvent,
    handleReadingEvent,
    getClientCount: () => wss.clients.size
  };
}
