import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SENSORS, generateReadingValue } from '../services/sensor-simulator/src/simulator.js';

describe('Sensor Simulator', () => {
  it('generates normal value around baseline when spike does not trigger', () => {
    const sensor = DEFAULT_SENSORS[0];
    // rng returns 0.99 (no spike when spikeProbability=0.18), then 0.5 (delta=0)
    const seq = [0.99, 0.5];
    let idx = 0;
    const val = generateReadingValue(sensor, 0.18, () => seq[idx++]);
    assert.equal(val, sensor.baseline);
  });

  it('generates spike value exceeding threshold when spike triggers', () => {
    const sensor = DEFAULT_SENSORS[0];
    // rng returns 0.05 (< 0.18 -> spike), then 0.5 (midpoint of spikeRange)
    const seq = [0.05, 0.5];
    let idx = 0;
    const val = generateReadingValue(sensor, 0.18, () => seq[idx++]);
    assert.ok(val > sensor.threshold);
  });
});
