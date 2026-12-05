import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateThreshold } from '../packages/shared/src/threshold.js';

describe('evaluateThreshold', () => {
  it('returns NORMAL when value is within threshold range', () => {
    const result = evaluateThreshold({ value: 25, threshold: 35, minThreshold: 12, unit: '°C' });
    assert.equal(result.alertStatus, 'NORMAL');
    assert.equal(result.breached, false);
    assert.equal(result.direction, null);
    assert.equal(result.reason, null);
  });

  it('returns NORMAL when value equals upper or lower threshold', () => {
    const upper = evaluateThreshold({ value: 35, threshold: 35, minThreshold: 12, unit: '°C' });
    const lower = evaluateThreshold({ value: 12, threshold: 35, minThreshold: 12, unit: '°C' });
    assert.equal(upper.alertStatus, 'NORMAL');
    assert.equal(lower.alertStatus, 'NORMAL');
  });

  it('returns ALERT when value exceeds max threshold', () => {
    const result = evaluateThreshold({ value: 40.5, threshold: 35, minThreshold: 12, unit: '°C' });
    assert.equal(result.alertStatus, 'ALERT');
    assert.equal(result.breached, true);
    assert.equal(result.direction, 'ABOVE_MAX');
    assert.match(result.reason, /40\.5 °C/);
  });

  it('returns ALERT when value is below minThreshold', () => {
    const result = evaluateThreshold({ value: 8, threshold: 35, minThreshold: 12, unit: '°C' });
    assert.equal(result.alertStatus, 'ALERT');
    assert.equal(result.breached, true);
    assert.equal(result.direction, 'BELOW_MIN');
    assert.match(result.reason, /12 °C/);
  });
});
