import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSensorPayload,
  validateReadingPayload,
  validateHistoryQuery
} from '../packages/shared/src/validation.js';

describe('validation helpers', () => {
  it('accepts valid sensor registration payload', () => {
    const res = validateSensorPayload({
      id: 'TEMP-01',
      name: 'Nhiệt độ Server',
      type: 'temperature',
      unit: '°C',
      location: 'Tầng 2',
      threshold: 35,
      minThreshold: 12
    });
    assert.equal(res.valid, true);
    assert.equal(res.value.id, 'TEMP-01');
    assert.equal(res.value.threshold, 35);
    assert.equal(res.value.minThreshold, 12);
  });

  it('rejects sensor registration when minThreshold >= threshold', () => {
    const res = validateSensorPayload({
      name: 'Test',
      type: 'temperature',
      unit: '°C',
      threshold: 20,
      minThreshold: 25
    });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.includes('minThreshold')));
  });

  it('validates reading payload and defaults recordedAt', () => {
    const res = validateReadingPayload({ value: 28.4 });
    assert.equal(res.valid, true);
    assert.equal(res.value.value, 28.4);
    assert.ok(Date.parse(res.value.recordedAt) > 0);
  });

  it('rejects non-numeric reading values and invalid timestamps', () => {
    const res = validateReadingPayload({ value: 'not-a-number', recordedAt: 'bad-date' });
    assert.equal(res.valid, false);
    assert.equal(res.errors.length, 2);
  });

  it('rejects history query where from > to', () => {
    const res = validateHistoryQuery({
      from: '2026-12-05T12:00:00Z',
      to: '2026-12-05T10:00:00Z'
    });
    assert.equal(res.valid, false);
  });
});
