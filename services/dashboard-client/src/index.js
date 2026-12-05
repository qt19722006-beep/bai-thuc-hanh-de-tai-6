import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getEnv, getNumberEnv } from '@iot/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = getNumberEnv('DASHBOARD_PORT', 3000);
const publicApiUrl = getEnv('PUBLIC_API_URL', 'http://localhost:3001');
const publicWsUrl = getEnv('PUBLIC_WS_URL', 'ws://localhost:4001');

app.get('/config.js', (_req, res) => {
  res.type('application/javascript');
  res.send(
    `window.__IOT_CONFIG__ = ${JSON.stringify({
      apiUrl: publicApiUrl,
      wsUrl: publicWsUrl
    })};`
  );
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dashboard-client', timestamp: new Date().toISOString() });
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(port, () => {
  console.log(`[dashboard-client] Serving dashboard at http://0.0.0.0:${port}`);
});
