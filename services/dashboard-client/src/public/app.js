const config = window.__IOT_CONFIG__ || {
  apiUrl: 'http://localhost:3001',
  wsUrl: 'ws://localhost:4001'
};

const state = {
  sensors: [],
  selectedSensorId: null,
  alerts: [],
  realtimeCount: 0
};

const el = {
  wsStatus: document.getElementById('ws-status'),
  wsStatusText: document.getElementById('ws-status-text'),
  kpiTotal: document.getElementById('kpi-total'),
  kpiNormal: document.getElementById('kpi-normal'),
  kpiAlert: document.getElementById('kpi-alert'),
  kpiEvents: document.getElementById('kpi-events'),
  sensorGrid: document.getElementById('sensor-grid'),
  alertFeed: document.getElementById('alert-feed'),
  alertCountBadge: document.getElementById('alert-count-badge'),
  historySelect: document.getElementById('history-sensor-select'),
  manualSelect: document.getElementById('manual-sensor-select'),
  selectedSensorLabel: document.getElementById('selected-sensor-label'),
  chartContainer: document.getElementById('chart-container'),
  historyTbody: document.getElementById('history-tbody'),
  toastContainer: document.getElementById('toast-container')
};

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString('vi-VN');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(title, body) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.innerHTML = `<strong>${escapeHtml(title)}</strong><div>${escapeHtml(body)}</div>`;
  el.toastContainer.prepend(node);
  setTimeout(() => node.remove(), 5000);
}

function renderKpis() {
  const total = state.sensors.length;
  let alertCount = 0;
  let normalCount = 0;

  for (const s of state.sensors) {
    if (s.latestReading?.alertStatus === 'ALERT') {
      alertCount += 1;
    } else if (s.latestReading) {
      normalCount += 1;
    }
  }

  el.kpiTotal.textContent = String(total);
  el.kpiNormal.textContent = String(normalCount);
  el.kpiAlert.textContent = String(alertCount);
  el.kpiEvents.textContent = String(state.realtimeCount);
}

function syncSelectOptions() {
  const optionsHtml = state.sensors
    .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.id)} - ${escapeHtml(s.name)}</option>`)
    .join('');

  el.historySelect.innerHTML = optionsHtml || '<option value="">Chưa có cảm biến</option>';
  el.manualSelect.innerHTML = optionsHtml || '<option value="">Chưa có cảm biến</option>';

  if (state.selectedSensorId && state.sensors.some((s) => s.id === state.selectedSensorId)) {
    el.historySelect.value = state.selectedSensorId;
    el.manualSelect.value = state.selectedSensorId;
  }
}

function renderSensors() {
  if (state.sensors.length === 0) {
    el.sensorGrid.innerHTML = '<div class="empty-state">Chưa có cảm biến nào được đăng ký.</div>';
    renderKpis();
    syncSelectOptions();
    return;
  }

  el.sensorGrid.innerHTML = state.sensors
    .map((s) => {
      const latest = s.latestReading;
      const isAlert = latest?.alertStatus === 'ALERT';
      const isSelected = s.id === state.selectedSensorId;
      const valueText = latest ? `${latest.value} ${s.unit}` : 'Chưa có dữ liệu';
      const ratio = latest && s.threshold > 0 ? Math.min(100, Math.max(4, (latest.value / s.threshold) * 100)) : 0;
      const badge = latest
        ? `<span class="badge ${isAlert ? 'badge-danger' : 'badge-ok'}">${escapeHtml(latest.alertStatus)}</span>`
        : '<span class="badge">WAITING</span>';

      return `
        <div class="sensor-card ${isAlert ? 'alert' : ''} ${isSelected ? 'selected' : ''}" data-sensor-id="${escapeHtml(s.id)}">
          <div class="sensor-card-top">
            <div>
              <div class="sensor-id">${escapeHtml(s.id)} · ${escapeHtml(s.type)}</div>
              <div class="sensor-name">${escapeHtml(s.name)}</div>
              <div class="sensor-meta">${escapeHtml(s.location || 'Chưa rõ vị trí')}</div>
            </div>
            ${badge}
          </div>
          <div class="sensor-reading-row">
            <span class="sensor-value">${escapeHtml(valueText)}</span>
            <span class="sensor-threshold">Ngưỡng: ${s.minThreshold !== null ? `${s.minThreshold} ~ ` : '≤ '}${s.threshold} ${escapeHtml(s.unit)}</span>
          </div>
          <div class="progress-track">
            <div class="progress-bar" style="width: ${ratio}%"></div>
          </div>
          <div class="sensor-meta">Cập nhật: ${latest ? escapeHtml(fmtTime(latest.recordedAt)) : '—'}</div>
        </div>
      `;
    })
    .join('');

  for (const card of el.sensorGrid.querySelectorAll('.sensor-card')) {
    card.addEventListener('click', () => {
      selectSensor(card.dataset.sensorId);
    });
  }

  renderKpis();
  syncSelectOptions();
}

function renderAlerts() {
  el.alertCountBadge.textContent = String(state.alerts.length);
  if (state.alerts.length === 0) {
    el.alertFeed.innerHTML = '<div class="empty-state">Chưa có cảnh báo vượt ngưỡng nào.</div>';
    return;
  }

  el.alertFeed.innerHTML = state.alerts
    .slice(0, 30)
    .map(
      (a) => `
      <div class="alert-item">
        <div class="alert-item-head">
          <span>${escapeHtml(a.sensorId)} · ${escapeHtml(a.sensorName)}</span>
          <span class="badge badge-danger">${escapeHtml(a.value)} / ${escapeHtml(a.threshold)}</span>
        </div>
        <div>${escapeHtml(a.message)}</div>
        <div class="alert-time">${escapeHtml(fmtTime(a.recordedAt))}</div>
      </div>
    `
    )
    .join('');
}

function renderChart(items, sensor) {
  if (!items || items.length === 0) {
    el.chartContainer.innerHTML = '<div class="empty-state">Chưa có dữ liệu trong khoảng thời gian này.</div>';
    return;
  }

  const ordered = [...items].reverse();
  const width = 760;
  const height = 190;
  const padL = 44;
  const padR = 18;
  const padT = 16;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = ordered.map((d) => d.value);
  const threshold = sensor?.threshold ?? ordered[0].threshold;
  const minVal = Math.min(...values, threshold) * 0.9;
  const maxVal = Math.max(...values, threshold) * 1.1 || 1;
  const span = maxVal - minVal || 1;

  const toX = (idx) => (ordered.length === 1 ? padL + plotW / 2 : padL + (idx / (ordered.length - 1)) * plotW);
  const toY = (val) => padT + plotH - ((val - minVal) / span) * plotH;

  const points = ordered.map((d, i) => `${toX(i).toFixed(1)},${toY(d.value).toFixed(1)}`).join(' ');
  const threshY = toY(threshold).toFixed(1);

  const dots = ordered
    .map((d, i) => {
      const color = d.alertStatus === 'ALERT' ? '#ef4444' : '#38bdf8';
      return `<circle cx="${toX(i).toFixed(1)}" cy="${toY(d.value).toFixed(1)}" r="3.5" fill="${color}" />`;
    })
    .join('');

  el.chartContainer.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="190" role="img" aria-label="Sensor chart">
      <line x1="${padL}" y1="${threshY}" x2="${width - padR}" y2="${threshY}" stroke="#ef4444" stroke-dasharray="5 4" stroke-width="1.5" />
      <text x="${padL + 4}" y="${Math.max(12, Number(threshY) - 4)}" fill="#fca5a5" font-size="11">Ngưỡng: ${escapeHtml(threshold)}</text>
      <polyline fill="none" stroke="#38bdf8" stroke-width="2" points="${points}" />
      ${dots}
      <text x="6" y="${padT + 8}" fill="#94a3b8" font-size="11">${maxVal.toFixed(1)}</text>
      <text x="6" y="${height - padB}" fill="#94a3b8" font-size="11">${minVal.toFixed(1)}</text>
    </svg>
  `;
}

async function loadHistory(sensorId) {
  if (!sensorId) return;
  const sensor = state.sensors.find((s) => s.id === sensorId);
  el.selectedSensorLabel.textContent = sensor ? `${sensor.id} · ${sensor.name}` : sensorId;

  const params = new URLSearchParams({ limit: '50' });
  const fromVal = document.getElementById('filter-from').value;
  const toVal = document.getElementById('filter-to').value;
  const alertOnly = document.getElementById('filter-alert-only').checked;

  if (fromVal) params.set('from', new Date(fromVal).toISOString());
  if (toVal) params.set('to', new Date(toVal).toISOString());
  if (alertOnly) params.set('alertOnly', 'true');

  const res = await fetch(`${config.apiUrl}/sensors/${encodeURIComponent(sensorId)}/readings?${params.toString()}`);
  if (!res.ok) {
    el.historyTbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Không thể tải lịch sử.</td></tr>';
    return;
  }

  const data = await res.json();
  renderChart(data.items, sensor);

  if (data.items.length === 0) {
    el.historyTbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Không có bản ghi phù hợp.</td></tr>';
    return;
  }

  el.historyTbody.innerHTML = data.items
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(fmtTime(r.recordedAt))}</td>
        <td>${escapeHtml(r.sensorId)}</td>
        <td><strong>${escapeHtml(r.value)} ${escapeHtml(r.unit || '')}</strong></td>
        <td>${escapeHtml(r.threshold)} ${escapeHtml(r.unit || '')}</td>
        <td><span class="badge ${r.alertStatus === 'ALERT' ? 'badge-danger' : 'badge-ok'}">${escapeHtml(r.alertStatus)}</span></td>
        <td>${escapeHtml(r.alertReason || 'Bình thường')}</td>
      </tr>
    `
    )
    .join('');
}

async function selectSensor(sensorId) {
  state.selectedSensorId = sensorId;
  renderSensors();
  await loadHistory(sensorId);
}

async function fetchInitialData() {
  const [sensorsRes, alertsRes] = await Promise.all([
    fetch(`${config.apiUrl}/sensors`),
    fetch(`${config.apiUrl}/alerts?limit=30`)
  ]);

  if (sensorsRes.ok) {
    const data = await sensorsRes.json();
    state.sensors = data.items || [];
    if (!state.selectedSensorId && state.sensors.length > 0) {
      state.selectedSensorId = state.sensors[0].id;
    }
    renderSensors();
    if (state.selectedSensorId) {
      await loadHistory(state.selectedSensorId);
    }
  }

  if (alertsRes.ok) {
    const alertData = await alertsRes.json();
    state.alerts = alertData.items || [];
    renderAlerts();
  }
}

function connectWebSocket() {
  const ws = new WebSocket(config.wsUrl);

  ws.addEventListener('open', () => {
    el.wsStatus.className = 'ws-pill connected';
    el.wsStatusText.textContent = 'WebSocket Realtime';
  });

  ws.addEventListener('close', () => {
    el.wsStatus.className = 'ws-pill disconnected';
    el.wsStatusText.textContent = 'Mất kết nối — thử lại...';
    setTimeout(connectWebSocket, 3000);
  });

  ws.addEventListener('message', async (event) => {
    const msg = JSON.parse(event.data);

    if (msg.type === 'welcome' && Array.isArray(msg.data?.recentAlerts) && state.alerts.length === 0) {
      state.alerts = msg.data.recentAlerts;
      renderAlerts();
      return;
    }

    if (msg.type === 'reading' && msg.data) {
      state.realtimeCount += 1;
      const reading = msg.data;
      const target = state.sensors.find((s) => s.id === reading.sensorId);
      if (target) {
        target.latestReading = reading;
        renderSensors();
      } else {
        await fetchInitialData();
      }
      if (reading.sensorId === state.selectedSensorId) {
        await loadHistory(state.selectedSensorId);
      }
      return;
    }

    if (msg.type === 'alert' && msg.data) {
      const alert = msg.data;
      state.alerts.unshift(alert);
      if (state.alerts.length > 50) state.alerts.length = 50;
      renderAlerts();
      showToast(`Cảnh báo: ${alert.sensorId}`, alert.message);
    }
  });
}

document.getElementById('btn-refresh').addEventListener('click', fetchInitialData);

document.getElementById('history-filter-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const sensorId = el.historySelect.value;
  if (sensorId) {
    await selectSensor(sensorId);
  }
});

document.getElementById('manual-reading-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const sensorId = el.manualSelect.value;
  const value = Number(document.getElementById('manual-value').value);
  const msgEl = document.getElementById('manual-reading-msg');

  const res = await fetch(`${config.apiUrl}/sensors/${encodeURIComponent(sensorId)}/readings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value, recordedAt: new Date().toISOString() })
  });

  if (res.ok) {
    msgEl.style.color = '#22c55e';
    msgEl.textContent = `Đã đẩy giá trị ${value} cho ${sensorId} vào RabbitMQ.`;
  } else {
    const err = await res.json().catch(() => ({}));
    msgEl.style.color = '#ef4444';
    msgEl.textContent = err.error || 'Lỗi khi gửi dữ liệu đo';
  }
});

document.getElementById('register-sensor-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById('register-sensor-msg');
  const minRaw = document.getElementById('reg-min-threshold').value;

  const payload = {
    id: document.getElementById('reg-id').value.trim(),
    name: document.getElementById('reg-name').value.trim(),
    type: document.getElementById('reg-type').value.trim(),
    unit: document.getElementById('reg-unit').value.trim(),
    location: document.getElementById('reg-location').value.trim(),
    threshold: Number(document.getElementById('reg-threshold').value),
    minThreshold: minRaw === '' ? null : Number(minRaw)
  };

  const res = await fetch(`${config.apiUrl}/sensors`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (res.ok) {
    msgEl.style.color = '#22c55e';
    msgEl.textContent = `Đã đăng ký cảm biến ${payload.id}.`;
    await fetchInitialData();
  } else {
    const err = await res.json().catch(() => ({}));
    msgEl.style.color = '#ef4444';
    msgEl.textContent = (err.details && err.details.join(', ')) || err.error || 'Đăng ký thất bại';
  }
});

fetchInitialData().catch((err) => console.error('Initial load error:', err));
connectWebSocket();
