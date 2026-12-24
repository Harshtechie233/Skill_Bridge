export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function text(value, label, { min = 0, max }) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw new HttpError(400, `${label} must be text`);
  value = value.trim();
  if (value.length < min) {
    throw new HttpError(400, min === 1 ? `${label} is required` : `${label} must be at least ${min} characters`);
  }
  if (value.length > max) throw new HttpError(400, `${label} must be ${max} characters or fewer`);
  return value;
}

export function oneOf(value, label, options) {
  if (!options.includes(value)) throw new HttpError(400, `${label} must be one of: ${options.join(', ')}`);
  return value;
}

export function id(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(404, 'Not found');
  return n;
}
