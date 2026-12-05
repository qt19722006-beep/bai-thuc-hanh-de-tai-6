function isFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Validate sensor registration payload.
 */
export function validateSensorPayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const type = typeof body.type === 'string' ? body.type.trim() : '';
  const unit = typeof body.unit === 'string' ? body.unit.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const threshold = Number(body.threshold);
  const hasMinThreshold = body.minThreshold !== undefined && body.minThreshold !== null && body.minThreshold !== '';
  const minThreshold = hasMinThreshold ? Number(body.minThreshold) : null;

  if (body.id !== undefined && !/^[a-zA-Z0-9_-]{2,64}$/.test(id)) {
    errors.push('id must be 2-64 alphanumeric, hyphen, or underscore characters');
  }
  if (!name) {
    errors.push('name is required');
  }
  if (!type) {
    errors.push('type is required');
  }
  if (!unit) {
    errors.push('unit is required');
  }
  if (!isFiniteNumber(threshold)) {
    errors.push('threshold must be a finite number');
  }
  if (hasMinThreshold && !isFiniteNumber(minThreshold)) {
    errors.push('minThreshold must be a finite number when provided');
  }
  if (isFiniteNumber(threshold) && isFiniteNumber(minThreshold) && minThreshold >= threshold) {
    errors.push('minThreshold must be strictly less than threshold');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      id: id || undefined,
      name,
      type,
      unit,
      location,
      threshold,
      minThreshold
    }
  };
}

/**
 * Validate sensor reading ingestion payload.
 */
export function validateReadingPayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object') {
    return { valid: false, errors: ['Request body must be a JSON object'] };
  }

  const value = Number(body.value);
  if (!isFiniteNumber(value)) {
    errors.push('value must be a finite number');
  }

  const rawTime = body.recordedAt ?? body.timestamp;
  let recordedAt = new Date().toISOString();
  if (rawTime !== undefined && rawTime !== null && rawTime !== '') {
    const parsedDate = new Date(rawTime);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push('recordedAt must be a valid ISO-8601 timestamp');
    } else {
      recordedAt = parsedDate.toISOString();
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: {
      value,
      recordedAt
    }
  };
}

/**
 * Validate historical readings query parameters (from, to, limit, alertOnly).
 */
export function validateHistoryQuery(query = {}) {
  const errors = [];
  let from = null;
  let to = null;

  if (query.from) {
    const parsed = new Date(query.from);
    if (Number.isNaN(parsed.getTime())) {
      errors.push('from must be a valid date/time');
    } else {
      from = parsed.toISOString();
    }
  }

  if (query.to) {
    const parsed = new Date(query.to);
    if (Number.isNaN(parsed.getTime())) {
      errors.push('to must be a valid date/time');
    } else {
      to = parsed.toISOString();
    }
  }

  if (from && to && new Date(from) > new Date(to)) {
    errors.push('from must be earlier than or equal to to');
  }

  let limit = 100;
  if (query.limit !== undefined && query.limit !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 1000) {
      errors.push('limit must be an integer between 1 and 1000');
    } else {
      limit = parsedLimit;
    }
  }

  const alertOnly = query.alertOnly === 'true' || query.alertOnly === true;

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    value: { from, to, limit, alertOnly }
  };
}
