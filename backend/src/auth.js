import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const COOKIE = 'skillbridge_session';
const LIFETIME = 30 * 24 * 60 * 60 * 1000;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  // With no stored hash, still do the work so response time doesn't reveal which emails exist.
  const [salt, key] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(actual, Buffer.from(key, 'hex')) && Boolean(stored);
}

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export function readToken(req) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && value) return hashToken(value);
  }
  return null;
}

export function startLogin(db, req, res, userId, now) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM logins WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO logins VALUES (?, ?, ?)').run(hashToken(token), userId, now + LIFETIME);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: LIFETIME, path: '/' });
}

export function clearCookie(req, res) {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
}

/** Limits failed logins per key within a time window. In-memory: resets on restart. */
export function failureLimiter({ max, windowMs }) {
  const entries = new Map();
  return {
    blocked(key, now) {
      const e = entries.get(key);
      if (e && e.until < now) entries.delete(key);
      return (entries.get(key)?.count ?? 0) >= max;
    },
    fail(key, now) {
      if (entries.size > 10000) for (const [k, v] of entries) if (v.until < now) entries.delete(k);
      const e = entries.get(key) ?? { count: 0, until: now + windowMs };
      e.count++;
      entries.set(key, e);
    },
    reset: (key) => entries.delete(key),
  };
}
