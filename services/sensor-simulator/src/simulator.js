export const DEFAULT_SENSORS = [
  {
    id: 'TEMP-01',
    name: 'Nhiệt độ Phòng Server',
    type: 'temperature',
    unit: '°C',
    location: 'Phòng Server Tầng 2',
    threshold: 35,
    minThreshold: 12,
    baseline: 24,
    jitter: 3.5,
    spikeRange: [37.5, 44.5]
  },
  {
    id: 'HUM-01',
    name: 'Độ ẩm Kho Lạnh A1',
    type: 'humidity',
    unit: '%',
    location: 'Kho Lạnh A1',
    threshold: 75,
    minThreshold: 25,
    baseline: 54,
    jitter: 7,
    spikeRange: [79, 91]
  },
  {
    id: 'GAS-01',
    name: 'Khí Gas Xưởng 1',
    type: 'gas',
    unit: 'ppm',
    location: 'Khu vực lò hơi',
    threshold: 300,
    minThreshold: null,
    baseline: 115,
    jitter: 40,
    spikeRange: [330, 460]
  },
  {
    id: 'VOLT-01',
    name: 'Điện áp Tủ Điện B1',
    type: 'voltage',
    unit: 'V',
    location: 'Trạm biến áp B1',
    threshold: 245,
    minThreshold: 195,
    baseline: 221,
    jitter: 8,
    spikeRange: [250, 265]
  },
  {
    id: 'VIB-01',
    name: 'Độ rung Động cơ M3',
    type: 'vibration',
    unit: 'mm/s',
    location: 'Dây chuyền đóng gói',
    threshold: 7.5,
    minThreshold: null,
    baseline: 3.1,
    jitter: 1.2,
    spikeRange: [8.1, 11.4]
  }
];

function round2(num) {
  return Math.round(num * 100) / 100;
}

export function generateReadingValue(sensor, spikeProbability = 0.18, rng = Math.random) {
  if (rng() < spikeProbability) {
    const [minSpike, maxSpike] = sensor.spikeRange;
    return round2(minSpike + rng() * (maxSpike - minSpike));
  }
  const delta = (rng() * 2 - 1) * sensor.jitter;
  return round2(sensor.baseline + delta);
}

export async function waitForApi(apiBaseUrl, maxRetries = 30, delayMs = 2000) {
  for (let i = 1; i <= maxRetries; i++) {
    try {
      const res = await fetch(`${apiBaseUrl}/health`);
      if (res.ok) return;
    } catch {
      // Retry until Sensor API becomes reachable
    }
    await new Promise((r) => setTimeout(r, delayMs));
  }
  throw new Error(`Sensor API at ${apiBaseUrl} did not become ready in time`);
}

export async function registerSensors(apiBaseUrl, sensors = DEFAULT_SENSORS) {
  for (const sensor of sensors) {
    const res = await fetch(`${apiBaseUrl}/sensors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: sensor.id,
        name: sensor.name,
        type: sensor.type,
        unit: sensor.unit,
        location: sensor.location,
        threshold: sensor.threshold,
        minThreshold: sensor.minThreshold
      })
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to register ${sensor.id}: ${res.status} ${text}`);
    }
  }
}

export async function sendReading(apiBaseUrl, sensor, value) {
  const res = await fetch(`${apiBaseUrl}/sensors/${encodeURIComponent(sensor.id)}/readings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      value,
      recordedAt: new Date().toISOString()
    })
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to send reading for ${sensor.id}: ${res.status} ${text}`);
  }
  return res.json();
}
