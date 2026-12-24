import { HttpError, id, text } from './util.js';

const PUBLIC_MAIL = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'yahoo.co.in', 'icloud.com', 'proton.me', 'protonmail.com', 'rediffmail.com'];

/** Matches confirmed email addresses to colleges by domain, for the college badge and the "only my college" filter. */
export function linkColleges(db, userId = null) {
  db.prepare(`UPDATE users SET college_id = CASE WHEN verified_at IS NULL OR deleted_at IS NOT NULL THEN NULL ELSE
    (SELECT id FROM colleges WHERE lower(users.email) LIKE '%@' || domain OR lower(users.email) LIKE '%@%.' || domain ORDER BY length(domain) DESC LIMIT 1) END
    WHERE ?1 IS NULL OR id = ?1`).run(userId);
}

export function contactRoute(api, { db, now, limiter, sendQuestion }) {
  api.post('/contact', (req, res) => {
    const question = {
      name: text(req.body.name, 'Name', { min: 1, max: 80 }), email: text(req.body.email, 'Email', { min: 5, max: 200 }),
      message: text(req.body.message, 'Message', { min: 5, max: 1500 }),
    };
    if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(question.email)) throw new HttpError(400, 'Enter a valid email address');
    if (limiter.blocked(req.ip, now())) throw new HttpError(429, 'Too many messages from here. Try again later.');
    limiter.fail(req.ip, now());
    db.prepare('INSERT INTO questions (name, email, message, created_at) VALUES (?, ?, ?, ?)').run(question.name, question.email, question.message, now());
    sendQuestion(question);
    res.status(201).json({});
  });
}

export function adminCommunityRoutes(router, { db, now }) {
  router.get('/community', (_req, res) => {
    res.json({
      questions: db.prepare('SELECT id, name, email, message, created_at AS createdAt FROM questions WHERE handled_at IS NULL ORDER BY id DESC LIMIT 100').all(),
      colleges: db.prepare('SELECT c.id, c.name, c.domain, (SELECT COUNT(*) FROM users WHERE college_id = c.id) AS members FROM colleges c ORDER BY c.name').all(),
    });
  });
  router.post('/questions/:id/done', (req, res) => {
    if (!db.prepare('UPDATE questions SET handled_at = ? WHERE id = ? AND handled_at IS NULL').run(now(), id(req.params.id)).changes) throw new HttpError(404, 'Not found');
    res.json({});
  });
  router.post('/colleges', (req, res) => {
    const name = text(req.body.name, 'College name', { min: 2, max: 120 });
    const domain = text(req.body.domain, 'Email domain', { min: 4, max: 100 }).toLowerCase().replace(/^@/, '');
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) throw new HttpError(400, 'Enter a domain such as college.ac.in');
    if (PUBLIC_MAIL.includes(domain)) throw new HttpError(400, 'Anyone can get an address there. Use the domain only this college has.');
    if (db.prepare('SELECT 1 FROM colleges WHERE domain = ?').get(domain)) throw new HttpError(409, 'A college already uses this domain');
    db.prepare('INSERT INTO colleges (name, domain, created_at) VALUES (?, ?, ?)').run(name, domain, now());
    linkColleges(db);
    res.status(201).json({});
  });
}
