/**
 * Evaluate a sensor reading value against configured threshold(s).
 *
 * @param {object} params
 * @param {number} params.value
 * @param {number} params.threshold - Upper warning/alert threshold (exclusive)
 * @param {number|null|undefined} [params.minThreshold] - Optional lower threshold (exclusive)
 * @param {string} [params.unit]
 * @returns {{ alertStatus: 'NORMAL' | 'ALERT', breached: boolean, direction: 'ABOVE_MAX' | 'BELOW_MIN' | null, reason: string | null }}
 */
export function evaluateThreshold({ value, threshold, minThreshold = null, unit = '' }) {
  const suffix = unit ? ` ${unit}` : '';

  if (typeof minThreshold === 'number' && Number.isFinite(minThreshold) && value < minThreshold) {
    return {
      alertStatus: 'ALERT',
      breached: true,
      direction: 'BELOW_MIN',
      reason: `Giá trị ${value}${suffix} thấp hơn ngưỡng dưới ${minThreshold}${suffix}`
    };
  }

  if (value > threshold) {
    return {
      alertStatus: 'ALERT',
      breached: true,
      direction: 'ABOVE_MAX',
      reason: `Giá trị ${value}${suffix} vượt ngưỡng cảnh báo ${threshold}${suffix}`
    };
  }

  return {
    alertStatus: 'NORMAL',
    breached: false,
    direction: null,
    reason: null
  };
}
