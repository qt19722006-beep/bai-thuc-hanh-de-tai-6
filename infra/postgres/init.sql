-- Schema for Đề tài 06 - Hệ thống giám sát cảm biến IoT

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

CREATE INDEX IF NOT EXISTS idx_alerts_sensor_time
    ON alerts (sensor_id, recorded_at DESC);
