import express from 'express';
import { randomBytes } from 'node:crypto';
import { tx } from './db.js';
import { HttpError, id } from './util.js';

const MAX_BYTES = 200 * 1024;

/** Photos arrive as base64 inside JSON, so this one path accepts more than the usual 50 kB. Goes before the shared parser. */
export const photoParser = express.json({ limit: '300kb' });

/** The browser crops and re-saves every photo as a small JPEG, which also drops the location a phone may have stored in it. */
function readJpeg(value) {
  const bytes = typeof value === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(value) ? Buffer.from(value, 'base64') : null;
  const jpeg = bytes?.length > 100 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
  if (!jpeg) throw new HttpError(400, 'Choose a photo');
  if (bytes.length > MAX_BYTES) throw new HttpError(400, 'That photo is too large');
  return bytes;
}

/** Call inside a transaction. */
export function removePhoto(db, userId) {
  db.prepare('UPDATE users SET photo = NULL WHERE id = ?').run(userId);
  return db.prepare('DELETE FROM photos WHERE user_id = ?').run(userId).changes;
}

// Each new photo gets a new key, so browsers can keep the old address for good.
const send = (res, row) => {
  if (!row) throw new HttpError(404, 'Photo not found');
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800, immutable' }).send(Buffer.from(row.data));
};

/** Only the photo of someone who made their passport public. Needs no sign-in. */
export function passportPhotoRoute(api, { db }) {
  api.get('/passport/:slug/photo/:key', (req, res) => {
    send(res, db.prepare(`SELECT p.data FROM photos p JOIN users u ON u.id = p.user_id
      WHERE u.passport = ? AND p.key = ? AND u.suspended_at IS NULL AND u.deleted_at IS NULL`).get(req.params.slug, req.params.key));
  });
}

export function photoRoutes(api, { db, me }) {
  api.get('/photos/:key', (req, res) => send(res, db.prepare('SELECT data FROM photos WHERE key = ?').get(req.params.key)));
  api.put('/me/photo', (req, res) => {
    const data = readJpeg(req.body.photo);
    const key = randomBytes(16).toString('base64url');
    tx(db, () => {
      removePhoto(db, req.userId);
      db.prepare('INSERT INTO photos (key, user_id, data) VALUES (?, ?, ?)').run(key, req.userId, data);
      db.prepare('UPDATE users SET photo = ? WHERE id = ?').run(key, req.userId);
    });
    res.json(me(req.userId));
  });
  api.post('/me/photo/remove', (req, res) => {
    tx(db, () => removePhoto(db, req.userId));
    res.json(me(req.userId));
  });
}

export function adminPhotoRoute(router, { db }) {
  router.post('/users/:id/remove-photo', (req, res) => {
    if (!tx(db, () => removePhoto(db, id(req.params.id)))) throw new HttpError(404, 'This person has no photo');
    res.json({});
  });
}
