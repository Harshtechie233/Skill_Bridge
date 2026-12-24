import express from 'express';
import { tx } from './db.js';
import { HttpError, id, oneOf, text } from './util.js';
import { adminPhotoRoute } from './photos.js';
import { adminCommunityRoutes } from './community.js';

/** Moderation: reports, disputed sessions and accounts. Mounted behind sign-in. */
export function adminRoutes(db, { now, sessions, signOutEverywhere }) {
  const router = express.Router();
  router.use((req, _res, next) => {
    // Everyone else gets the same answer as for a page that doesn't exist.
    if (!db.prepare('SELECT 1 FROM users WHERE id = ? AND is_admin = 1').get(req.userId)) throw new HttpError(404, 'Not found');
    next();
  });

  adminCommunityRoutes(router, { db, now });
  adminPhotoRoute(router, { db });

  router.get('/overview', (_req, res) => {
    const n = (sql, ...args) => db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(...args).n;
    const week = now() - 7 * 24 * 60 * 60 * 1000;
    res.json({
      members: n('users WHERE deleted_at IS NULL'),
      newMembers: n('users WHERE deleted_at IS NULL AND created_at > ?', week),
      completed: n("sessions WHERE status = 'completed'"),
      booked: n("sessions WHERE status = 'accepted'"),
      openRequests: n("requests WHERE status = 'open'"),
      openReports: n('reports WHERE resolved_at IS NULL'),
      disputes: n("sessions WHERE status = 'disputed'"),
    });
  });

  router.get('/reports', (req, res) => {
    const open = req.query.resolved !== '1';
    res.json(db.prepare(`SELECT r.id, r.reason, r.details, r.created_at AS createdAt, r.resolved_at AS resolvedAt, r.outcome,
        a.id AS reporterId, a.name AS reporterName, b.id AS subjectId, b.name AS subjectName, b.suspended_at IS NOT NULL AS suspended,
        (SELECT COUNT(*) FROM reports x WHERE x.subject_id = r.subject_id) AS subjectReports
      FROM reports r JOIN users a ON a.id = r.reporter_id JOIN users b ON b.id = r.subject_id
      WHERE r.resolved_at IS ${open ? '' : 'NOT'} NULL ORDER BY r.id ${open ? '' : 'DESC'} LIMIT 200`).all());
  });

  router.post('/reports/:id/resolve', (req, res) => {
    const outcome = text(req.body.outcome, 'What you did', { min: 1, max: 300 });
    const { changes } = db.prepare('UPDATE reports SET resolved_at = ?, resolved_by = ?, outcome = ? WHERE id = ? AND resolved_at IS NULL')
      .run(now(), req.userId, outcome, id(req.params.id));
    if (!changes) throw new HttpError(404, 'No open report found');
    res.json({});
  });

  router.get('/disputes', (_req, res) => {
    res.json(db.prepare(`SELECT s.id, s.starts_at AS startsAt, s.minutes, s.credits, k.name AS skill,
        l.id AS learnerId, l.name AS learnerName, t.id AS teacherId, t.name AS teacherName
      FROM sessions s JOIN skills k ON k.id = s.skill_id JOIN users l ON l.id = s.learner_id JOIN users t ON t.id = s.teacher_id
      WHERE s.status = 'disputed' ORDER BY s.starts_at LIMIT 200`).all());
  });

  router.post('/disputes/:id/:outcome', (req, res) => {
    sessions.resolve(id(req.params.id), oneOf(req.params.outcome, 'Outcome', ['refund', 'pay']), req.userId);
    res.json({});
  });

  router.get('/users', (req, res) => {
    const q = text(req.query.q, 'Search', { max: 100 });
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    res.json(db.prepare(`SELECT id, name, email, created_at AS createdAt, verified_at IS NOT NULL AS verified,
        suspended_at IS NOT NULL AS suspended, is_admin AS isAdmin, photo
      FROM users WHERE deleted_at IS NULL AND (name LIKE :like ESCAPE '\\' OR email LIKE :like ESCAPE '\\')
      ORDER BY suspended_at IS NULL, id DESC LIMIT 50`).all({ like }));
  });

  router.post('/users/:id/suspend', (req, res) => {
    const userId = id(req.params.id);
    tx(db, () => {
      const { changes } = db.prepare(`UPDATE users SET suspended_at = ? WHERE id = ? AND is_admin = 0
        AND suspended_at IS NULL AND deleted_at IS NULL`).run(now(), userId);
      if (!changes) throw new HttpError(409, "This account can't be suspended");
      sessions.endAll(userId);
      signOutEverywhere(userId);
    });
    res.json({});
  });

  router.post('/users/:id/restore', (req, res) => {
    const { changes } = db.prepare('UPDATE users SET suspended_at = NULL WHERE id = ? AND suspended_at IS NOT NULL').run(id(req.params.id));
    if (!changes) throw new HttpError(409, "This account isn't suspended");
    res.json({});
  });

  router.post('/reviews/:id/remove', (req, res) => {
    const { changes } = db.prepare('DELETE FROM reviews WHERE id = ?').run(id(req.params.id));
    if (!changes) throw new HttpError(404, 'Review not found');
    res.json({});
  });

  return router;
}
