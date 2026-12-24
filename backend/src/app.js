import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORIES, tx } from './db.js';
import { HttpError, id, oneOf, text } from './util.js';
import { checkPassword, clearCookie, failureLimiter, hashPassword, hashToken, readToken, startLogin } from './auth.js';
import { compose, consoleMailer } from './mail.js';
import { adminRoutes } from './admin-routes.js';
import { contactRoute, linkColleges } from './community.js';
import { AI_LIMIT, SEAT_LIMIT, featureRoutes, passportRoute } from './features.js';
import { calendarRoutes } from './calendar.js';
import { passportPhotoRoute, photoParser, photoRoutes, removePhoto } from './photos.js';
import { MINUTES, WELCOME_CREDITS, creditsFor, sessionService } from './sessions.js';

const PAGE = 24;
const MESSAGE_PAGE = 50;
const HOUR = 60 * 60 * 1000;
const TOKEN_LIFETIME = { verify: 72 * HOUR, reset: HOUR };
const REPORT_REASONS = ['Harassment or abuse', "Didn't turn up", 'Spam or scam', 'Asked for money', 'Fake profile', 'Something else'];
/** Accounts other people can find and contact. */
const ACTIVE = 'suspended_at IS NULL AND deleted_at IS NULL';

export function createApp(db, {
  now = Date.now, staticDir, trustProxy, mail = consoleMailer, appUrl = 'http://localhost:5173', supportEmail = '',
  ai = null, iceServers = [],
} = {}) {
  appUrl = appUrl.replace(/\/+$/, '');
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', trustProxy);

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"],
        // Calls send video between browsers, and a shared picture of it back to this page only.
        mediaSrc: ["'self'", 'blob:'], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
      },
    },
  }));

  // ---- Email ----
  /** Sends in the background: a slow or failing mail server must not hold up or break the request. */
  function email(user, subject, body, button, path, footer) {
    mail.send({ to: user.email, subject, ...compose({ greeting: `Hi ${user.name},`, body, button, url: appUrl + path, footer }) })
      .catch((err) => console.error('Email not sent:', err.message));
  }
  function newToken(userId, kind) {
    const token = randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM email_tokens WHERE (user_id = ? AND kind = ?) OR expires_at < ?').run(userId, kind, now());
    db.prepare('INSERT INTO email_tokens VALUES (?, ?, ?, ?)').run(hashToken(token), userId, kind, now() + TOKEN_LIFETIME[kind]);
    return token;
  }
  /** The user a still-valid emailed link belongs to. Using a link ends it. */
  function useToken(token, kind) {
    const hash = hashToken(String(token ?? ''));
    const row = db.prepare(`SELECT u.id, u.suspended_at FROM email_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = ? AND t.kind = ? AND t.expires_at > ?`).get(hash, kind, now());
    if (!row) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.');
    db.prepare('DELETE FROM email_tokens WHERE token_hash = ?').run(hash);
    return row;
  }
  // The token goes after # so it never reaches server logs or other sites.
  function sendVerification(user) {
    email(user, 'Confirm your email for SkillBridge', 'Confirm this is your email address so you can book sessions and message other students.',
      'Confirm email', `/verify#${newToken(user.id, 'verify')}`, "The link works for 3 days. If you didn't create this account, ignore this email.");
  }

  // ---- Live updates (server-sent events) ----
  const streams = new Map(); // userId -> Set of { res, token }
  function push(userId, event) {
    for (const { res } of streams.get(userId) ?? []) res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
  function closeStreams(userId, matches = () => true) {
    for (const s of [...(streams.get(userId) ?? [])]) if (matches(s)) s.res.end();
  }
  function notify(userId, body, link) {
    db.prepare('INSERT INTO notifications (user_id, body, link, created_at) VALUES (?, ?, ?, ?)').run(userId, body, link, now());
    push(userId, { type: 'update' });
    if (!mail.delivers) return;
    const user = db.prepare(`SELECT name, email FROM users WHERE id = ? AND email_updates = 1 AND verified_at IS NOT NULL AND ${ACTIVE}`).get(userId);
    if (user) email(user, body.length > 90 ? 'An update on SkillBridge' : body, `${body}.`, 'Open SkillBridge', link, 'You can turn these emails off in your SkillBridge settings.');
  }
  function tellAdmins(body) {
    for (const admin of db.prepare('SELECT id FROM users WHERE is_admin = 1').all()) notify(admin.id, body, '/admin');
  }
  function signOutEverywhere(userId, exceptToken = '') {
    db.prepare('DELETE FROM logins WHERE user_id = ? AND token_hash <> ?').run(userId, exceptToken);
    closeStreams(userId, (s) => s.token !== exceptToken);
  }

  const sessions = sessionService(db, { now, notify });
  const loginFailures = failureLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
  const signups = failureLimiter({ max: 20, windowMs: HOUR });
  const emailsSent = failureLimiter({ max: 5, windowMs: HOUR });
  const resetsAsked = failureLimiter({ max: 20, windowMs: HOUR });
  const writes = failureLimiter({ max: 60, windowMs: 60 * 1000 });
  const signals = failureLimiter({ max: 900, windowMs: 60 * 1000 });
  const questionsSent = failureLimiter({ max: 5, windowMs: HOUR });
  const reportsMade = failureLimiter({ max: 10, windowMs: 24 * HOUR });

  // ---- Shared queries ----
  const RATING = `(SELECT ROUND(AVG(rating), 1) FROM reviews WHERE subject_id = u.id) AS rating,
    (SELECT COUNT(*) FROM reviews WHERE subject_id = u.id) AS reviewCount,
    (SELECT COUNT(*) FROM sessions WHERE teacher_id = u.id AND status = 'completed') AS taught`;

  function skillsOf(userId) {
    const rows = db.prepare(`SELECT s.id, s.name, s.category, us.kind, us.level FROM user_skills us
      JOIN skills s ON s.id = us.skill_id WHERE us.user_id = ? ORDER BY s.name`).all(userId);
    const pick = (kind) => rows.filter((r) => r.kind === kind).map(({ kind: _, ...r }) => r);
    return { offers: pick('offer'), wants: pick('want') };
  }

  function me(userId) {
    const { admin, ...user } = db.prepare(`SELECT u.id, u.email, u.name, u.college, u.bio, u.availability, u.is_admin AS admin,
      u.verified_at IS NOT NULL AS verified, u.email_updates AS emailUpdates, u.instant_help AS instantHelp, u.reminders, u.passport, u.photo,
      c.name AS verifiedCollege, ${RATING}
      FROM users u LEFT JOIN colleges c ON c.id = u.college_id WHERE u.id = ?`).get(userId);
    const held = db.prepare(`SELECT COALESCE(SUM(credits), 0) AS n FROM sessions
      WHERE learner_id = ? AND status IN ('accepted','disputed')`).get(userId).n;
    const count = (sql) => db.prepare(sql).get(userId).n;
    return {
      ...user,
      // How many things wait for an admin; null for everyone else.
      adminTasks: admin ? db.prepare(`SELECT (SELECT COUNT(*) FROM reports WHERE resolved_at IS NULL)
        + (SELECT COUNT(*) FROM sessions WHERE status = 'disputed') + (SELECT COUNT(*) FROM questions WHERE handled_at IS NULL) AS n`).get().n : null,
      ...skillsOf(userId), credits: sessions.balance(userId), held,
      unreadMessages: count('SELECT COUNT(*) AS n FROM messages WHERE recipient_id = ? AND read_at IS NULL'),
      unreadNotifications: count('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL'),
    };
  }

  function requireUser(userId) {
    const user = db.prepare(`SELECT id, name, photo, ${ACTIVE} AS active FROM users WHERE id = ?`).get(userId);
    if (!user) throw new HttpError(404, 'Student not found');
    return user;
  }

  const blockedEitherWay = `EXISTS (SELECT 1 FROM blocks WHERE (blocker_id = :me AND blocked_id = u.id) OR (blocker_id = u.id AND blocked_id = :me))`;
  const canContact = (me, other) => Boolean(db.prepare(`SELECT 1 FROM users u WHERE u.id = :other AND ${ACTIVE} AND NOT ${blockedEitherWay}`).get({ me, other }));
  function requireContact(me, other) {
    if (!db.prepare('SELECT 1 FROM users WHERE id = ? AND verified_at IS NOT NULL').get(me)) {
      throw new HttpError(403, 'Confirm your email address first. We sent you a link.');
    }
    if (other && other !== me && !canContact(me, other)) throw new HttpError(403, "This person isn't available");
  }

  /** Finds a skill by name (any case), adding it if it is new. */
  function skillId(name, category) {
    name = text(name, 'Skill', { min: 1, max: 40 });
    const found = db.prepare('SELECT id FROM skills WHERE name = ?').get(name);
    if (found) return found.id;
    category = oneOf(category ?? 'Other', 'Category', CATEGORIES);
    return Number(db.prepare('INSERT INTO skills (name, category) VALUES (?, ?)').run(name, category).lastInsertRowid);
  }

  const teaches = (userId, skill) =>
    db.prepare("SELECT 1 FROM user_skills WHERE user_id = ? AND skill_id = ? AND kind = 'offer'").get(userId, skill);

  // ---- API ----
  const api = express.Router();
  api.use('/me/photo', photoParser);
  api.use(express.json({ limit: '50kb' }));
  api.use((req, _res, next) => {
    // Other sites can't send JSON with our cookie without a CORS preflight, which we never allow.
    if (req.method !== 'GET' && !req.is('application/json')) throw new HttpError(415, 'Send JSON');
    next();
  });

  api.get('/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ ok: true });
  });
  api.get('/config', (_req, res) => res.json({
    supportEmail, sendsEmail: mail.delivers, ai: Boolean(ai), aiLimit: AI_LIMIT, seatLimit: SEAT_LIMIT,
  }));

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const password = (value) => {
    if (typeof value !== 'string' || value.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
    if (value.length > 200) throw new HttpError(400, 'Password must be 200 characters or fewer');
    return value;
  };

  const emailAddress = (value) => {
    const address = text(value, 'Email', { min: 1, max: 200 }).toLowerCase();
    if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(address)) throw new HttpError(400, 'Enter a valid email address');
    return address;
  };

  passportRoute(api, { db });
  passportPhotoRoute(api, { db });
  contactRoute(api, { db, now, limiter: questionsSent, sendQuestion: (q) => {
    if (supportEmail) email({ name: 'SkillBridge team', email: supportEmail }, 'A question from the website', `${q.name} (${q.email}) wrote: ${q.message}`, 'Open admin', '/admin', 'Sent from the Contact page.');
  } });

  api.post('/signup', wrap(async (req, res) => {
    const name = text(req.body.name, 'Name', { min: 1, max: 60 });
    const address = emailAddress(req.body.email);
    const plain = password(req.body.password);
    if (signups.blocked(req.ip, now())) throw new HttpError(429, 'Too many sign-ups from here. Try again later.');
    const hash = await hashPassword(plain);
    const userId = tx(db, () => {
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(address)) {
        throw new HttpError(409, 'An account with this email already exists');
      }
      // With no email service there is no way to confirm an address, so it counts as confirmed.
      const newId = Number(db.prepare('INSERT INTO users (email, password, name, created_at, verified_at) VALUES (?, ?, ?, ?, ?)')
        .run(address, hash, name, now(), mail.delivers ? null : now()).lastInsertRowid);
      sessions.entry(newId, WELCOME_CREDITS, 'welcome');
      return newId;
    });
    signups.fail(req.ip, now());
    linkColleges(db, userId);
    if (mail.delivers) sendVerification({ id: userId, name, email: address });
    startLogin(db, req, res, userId, now());
    res.status(201).json(me(userId));
  }));

  api.post('/login', wrap(async (req, res) => {
    const address = text(req.body.email, 'Email', { min: 1, max: 200 }).toLowerCase();
    const plain = typeof req.body.password === 'string' ? req.body.password.slice(0, 200) : '';
    const key = `${req.ip} ${address}`;
    if (loginFailures.blocked(key, now())) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const user = db.prepare('SELECT id, password, suspended_at FROM users WHERE email = ? AND deleted_at IS NULL').get(address);
    if (!(await checkPassword(plain, user?.password))) {
      loginFailures.fail(key, now());
      throw new HttpError(401, 'Wrong email or password');
    }
    loginFailures.reset(key);
    if (user.suspended_at) throw new HttpError(403, 'This account is suspended. Contact support if you think this is a mistake.');
    startLogin(db, req, res, user.id, now());
    res.json(me(user.id));
  }));

  // Always answers the same way, so it can't be used to find out who has an account.
  api.post('/forgot-password', (req, res) => {
    const address = emailAddress(req.body.email);
    if (resetsAsked.blocked(req.ip, now())) throw new HttpError(429, 'Too many requests from here. Try again later.');
    resetsAsked.fail(req.ip, now());
    const user = db.prepare(`SELECT id, name, email FROM users WHERE email = ? AND ${ACTIVE}`).get(address);
    if (user && !emailsSent.blocked(`reset ${user.id}`, now())) {
      emailsSent.fail(`reset ${user.id}`, now());
      email(user, 'Reset your SkillBridge password', 'Someone asked to reset the password for your account. Choose a new one with the button below.',
        'Choose a new password', `/reset-password#${newToken(user.id, 'reset')}`, "The link works for 1 hour. If this wasn't you, ignore this email and your password stays the same.");
    }
    res.json({});
  });

  api.post('/reset-password', wrap(async (req, res) => {
    const hash = await hashPassword(password(req.body.password));
    const user = useToken(req.body.token, 'reset');
    if (user.suspended_at) throw new HttpError(403, 'This account is suspended.');
    // Opening the link also proves the address is theirs.
    db.prepare('UPDATE users SET password = ?, verified_at = COALESCE(verified_at, ?) WHERE id = ?').run(hash, now(), user.id);
    linkColleges(db, user.id);
    signOutEverywhere(user.id);
    startLogin(db, req, res, user.id, now());
    res.json(me(user.id));
  }));

  api.post('/verify', (req, res) => {
    const user = useToken(req.body.token, 'verify');
    db.prepare('UPDATE users SET verified_at = ? WHERE id = ?').run(now(), user.id);
    linkColleges(db, user.id);
    push(user.id, { type: 'update' });
    res.json({});
  });

  // Everything below needs a signed-in user.
  api.use((req, _res, next) => {
    req.token = readToken(req);
    const login = req.token && db.prepare('SELECT user_id FROM logins WHERE token_hash = ? AND expires_at > ?').get(req.token, now());
    if (!login) throw new HttpError(401, 'Please sign in');
    req.userId = login.user_id;
    if (req.path.startsWith('/rooms/')) {
      // Starting a call takes many small messages.
      if (signals.blocked(req.userId, now())) throw new HttpError(429, 'Too many call messages. Rejoin the call.');
      signals.fail(req.userId, now());
    } else if (req.method !== 'GET') {
      if (writes.blocked(req.userId, now())) throw new HttpError(429, "You're doing that too fast. Wait a minute and try again.");
      writes.fail(req.userId, now());
    }
    next();
  });

  api.post('/logout', (req, res) => {
    db.prepare('DELETE FROM logins WHERE token_hash = ?').run(req.token);
    closeStreams(req.userId, (s) => s.token === req.token);
    clearCookie(req, res);
    res.json({});
  });

  api.get('/events', (req, res) => {
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 3000\n\n');
    const stream = { res, token: req.token };
    if (!streams.has(req.userId)) streams.set(req.userId, new Set());
    streams.get(req.userId).add(stream);
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25000);
    res.on('close', () => {
      clearInterval(heartbeat);
      const set = streams.get(req.userId);
      set?.delete(stream);
      if (set?.size === 0) streams.delete(req.userId);
    });
  });

  api.get('/me', (req, res) => res.json(me(req.userId)));
  photoRoutes(api, { db, me });
  calendarRoutes(api, { db, now, appUrl });

  api.put('/me', (req, res) => {
    const b = req.body;
    const name = text(b.name, 'Name', { min: 1, max: 60 });
    const college = text(b.college, 'College', { max: 100 });
    const bio = text(b.bio, 'About you', { max: 600 });
    const availability = text(b.availability, 'Availability', { max: 200 });
    tx(db, () => {
      db.prepare('UPDATE users SET name = ?, college = ?, bio = ?, availability = ? WHERE id = ?')
        .run(name, college, bio, availability, req.userId);
      db.prepare('DELETE FROM user_skills WHERE user_id = ?').run(req.userId);
      for (const [kind, list] of [['offer', b.offers], ['want', b.wants]]) {
        if (!Array.isArray(list)) throw new HttpError(400, 'Skills are missing');
        if (list.length > 15) throw new HttpError(400, 'Add up to 15 skills in each list');
        for (const item of list) {
          const level = oneOf(item?.level, 'Level', ['beginner', 'intermediate', 'advanced']);
          db.prepare('INSERT OR REPLACE INTO user_skills VALUES (?, ?, ?, ?)')
            .run(req.userId, skillId(item.name, item.category), kind, level);
        }
      }
      const both = db.prepare(`SELECT s.name FROM user_skills a JOIN user_skills b
        ON a.user_id = b.user_id AND a.skill_id = b.skill_id AND a.kind = 'offer' AND b.kind = 'want'
        JOIN skills s ON s.id = a.skill_id WHERE a.user_id = ?`).get(req.userId);
      if (both) throw new HttpError(400, `${both.name} is in both lists. Keep it in one.`);
    });
    res.json(me(req.userId));
  });

  api.put('/me/preferences', (req, res) => {
    for (const [field, column] of [['emailUpdates', 'email_updates'], ['instantHelp', 'instant_help'], ['reminders', 'reminders']]) {
      if (typeof req.body[field] === 'boolean') db.prepare(`UPDATE users SET ${column} = ? WHERE id = ?`).run(req.body[field] ? 1 : 0, req.userId);
    }
    res.json(me(req.userId));
  });

  /** Asks for the password again before a sensitive change. */
  async function confirmPassword(req, value) {
    const key = `password ${req.userId}`;
    if (loginFailures.blocked(key, now())) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.');
    const { password: stored } = db.prepare('SELECT password FROM users WHERE id = ?').get(req.userId);
    if (!(await checkPassword(String(value ?? '').slice(0, 200), stored))) {
      loginFailures.fail(key, now());
      throw new HttpError(400, 'Current password is wrong');
    }
  }

  api.post('/me/verification', (req, res) => {
    const user = db.prepare('SELECT id, name, email FROM users WHERE id = ? AND verified_at IS NULL').get(req.userId);
    if (!user) throw new HttpError(409, 'Your email is already confirmed');
    if (emailsSent.blocked(`verify ${user.id}`, now())) throw new HttpError(429, 'We sent several emails already. Try again in an hour.');
    emailsSent.fail(`verify ${user.id}`, now());
    sendVerification(user);
    res.json({});
  });

  api.put('/me/email', wrap(async (req, res) => {
    const address = emailAddress(req.body.email);
    await confirmPassword(req, req.body.password);
    if (emailsSent.blocked(`verify ${req.userId}`, now())) throw new HttpError(429, 'Too many changes. Try again in an hour.');
    tx(db, () => {
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(address)) throw new HttpError(409, 'That email is already in use');
      db.prepare('UPDATE users SET email = ?, verified_at = ? WHERE id = ?').run(address, mail.delivers ? null : now(), req.userId);
      // Links sent to the old address stop working.
      db.prepare('DELETE FROM email_tokens WHERE user_id = ?').run(req.userId);
    });
    linkColleges(db, req.userId);
    if (mail.delivers) {
      emailsSent.fail(`verify ${req.userId}`, now());
      sendVerification(db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.userId));
    }
    res.json(me(req.userId));
  }));

  api.get('/me/export', (req, res) => {
    const all = (sql) => db.prepare(sql).all({ me: req.userId });
    const { adminTasks: _, unreadMessages: __, unreadNotifications: ___, ...profile } = me(req.userId);
    const photo = db.prepare('SELECT data FROM photos WHERE user_id = ?').get(req.userId);
    res.attachment('skillbridge-data.json').json({
      profile: { ...profile, photo: photo ? `data:image/jpeg;base64,${Buffer.from(photo.data).toString('base64')}` : null },
      requests: all('SELECT title, details, minutes, status, created_at FROM requests WHERE user_id = :me'),
      sessions: all(`SELECT k.name AS skill, s.learner_id = :me AS learning, s.starts_at, s.minutes, s.credits, s.place, s.note, s.status
        FROM sessions s JOIN skills k ON k.id = s.skill_id WHERE s.learner_id = :me OR s.teacher_id = :me`),
      classes: all('SELECT title, details, starts_at, minutes, seats, status FROM classes WHERE teacher_id = :me'),
      credits: all('SELECT amount, kind, created_at FROM ledger WHERE user_id = :me'),
      messages: all('SELECT sender_id = :me AS sent, body, created_at FROM messages WHERE sender_id = :me OR recipient_id = :me'),
      reviewsWritten: all('SELECT rating, comment, created_at FROM reviews WHERE reviewer_id = :me'),
      reviewsReceived: all('SELECT rating, comment, created_at FROM reviews WHERE subject_id = :me'),
    });
  });

  // Sessions and credits belong to two people, so the account is emptied rather than removed.
  api.post('/me/delete', wrap(async (req, res) => {
    await confirmPassword(req, req.body.password);
    tx(db, () => {
      sessions.endAll(req.userId);
      removePhoto(db, req.userId);
      db.prepare(`UPDATE users SET email = ?, password = '', name = 'Deleted account', college = '', bio = '', availability = '',
        verified_at = NULL, is_admin = 0, college_id = NULL, passport = NULL, deleted_at = ? WHERE id = ?`).run(`deleted-${req.userId}@deleted.invalid`, now(), req.userId);
      for (const sql of ['user_skills WHERE user_id = :me', 'notifications WHERE user_id = :me', 'email_tokens WHERE user_id = :me',
        'blocks WHERE blocker_id = :me OR blocked_id = :me']) db.prepare(`DELETE FROM ${sql}`).run({ me: req.userId });
      signOutEverywhere(req.userId);
    });
    clearCookie(req, res);
    res.json({});
  }));

  api.put('/me/password', wrap(async (req, res) => {
    const next = password(req.body.next);
    await confirmPassword(req, req.body.current);
    const hash = await hashPassword(next);
    db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, req.userId);
    signOutEverywhere(req.userId, req.token);
    res.json({});
  }));

  api.get('/skills', (_req, res) => {
    res.json({ categories: CATEGORIES, skills: db.prepare('SELECT id, name, category FROM skills ORDER BY name').all() });
  });

  // ---- Finding people ----
  api.get('/users', (req, res) => {
    const q = text(req.query.q, 'Search', { max: 60 });
    const category = req.query.category ? oneOf(req.query.category, 'Category', CATEGORIES) : '';
    const campus = req.query.campus === '1' ? 1 : 0;
    const page = Math.max(0, Math.trunc(Number(req.query.page)) || 0);
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    // teachesYou: skills they offer that I want. learnsFromYou: skills I offer that they want.
    const overlap = (theirs, mine) => `(SELECT COUNT(*) FROM user_skills t JOIN user_skills m
      ON m.skill_id = t.skill_id AND m.user_id = :me AND m.kind = '${mine}' WHERE t.user_id = u.id AND t.kind = '${theirs}')`;
    const rows = db.prepare(`SELECT * FROM (SELECT u.id, u.name, u.photo, u.college, u.bio, ${RATING},
        (SELECT name FROM colleges WHERE id = u.college_id) AS verifiedCollege,
        u.college_id IS NOT NULL AND u.college_id = (SELECT college_id FROM users WHERE id = :me) AS sameCollege,
        ${overlap('offer', 'want')} AS teachesYou, ${overlap('want', 'offer')} AS learnsFromYou
      FROM users u WHERE u.id <> :me AND ${ACTIVE} AND NOT ${blockedEitherWay}
        AND EXISTS (SELECT 1 FROM user_skills us JOIN skills s ON s.id = us.skill_id
          WHERE us.user_id = u.id AND us.kind = 'offer' AND (:category = '' OR s.category = :category)
          AND (:q = '' OR s.name LIKE :like ESCAPE '\\' OR u.name LIKE :like ESCAPE '\\')))
      WHERE (:matches = 0 OR teachesYou + learnsFromYou > 0) AND (:campus = 0 OR sameCollege)
      ORDER BY (teachesYou > 0 AND learnsFromYou > 0) DESC, teachesYou DESC, sameCollege DESC, learnsFromYou DESC, rating DESC, id
      LIMIT ${PAGE + 1} OFFSET :offset`)
      .all({ me: req.userId, category, q, like, campus, matches: req.query.matches === '1' ? 1 : 0, offset: page * PAGE });
    res.json({ users: rows.slice(0, PAGE).map((u) => ({ ...u, ...skillsOf(u.id) })), more: rows.length > PAGE });
  });

  api.get('/users/:id', (req, res) => {
    const userId = id(req.params.id);
    const user = db.prepare(`SELECT u.id, u.name, u.photo, u.college, u.bio, u.availability, u.passport, u.created_at AS joinedAt,
        (SELECT name FROM colleges WHERE id = u.college_id) AS verifiedCollege, ${RATING},
        EXISTS (SELECT 1 FROM blocks WHERE blocker_id = :me AND blocked_id = u.id) AS blocked
      FROM users u WHERE u.id = :id AND ${ACTIVE}
        AND NOT EXISTS (SELECT 1 FROM blocks WHERE blocker_id = u.id AND blocked_id = :me)`).get({ id: userId, me: req.userId });
    if (!user) throw new HttpError(404, 'Student not found');
    const reviews = db.prepare(`SELECT r.id, r.rating, r.comment, r.created_at AS createdAt, u.id AS reviewerId,
        u.name AS reviewerName, k.name AS skill, s.teacher_id = r.subject_id AS asTeacher
      FROM reviews r JOIN users u ON u.id = r.reviewer_id JOIN sessions s ON s.id = r.session_id
      JOIN skills k ON k.id = s.skill_id WHERE r.subject_id = ? ORDER BY r.id DESC LIMIT 50`).all(userId);
    res.json({ ...user, ...skillsOf(userId), reviews });
  });

  // ---- Safety ----
  api.get('/blocks', (req, res) => {
    res.json(db.prepare('SELECT u.id, u.name FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id = ? ORDER BY u.name').all(req.userId));
  });
  api.post('/users/:id/block', (req, res) => {
    const other = requireUser(id(req.params.id));
    if (other.id === req.userId) throw new HttpError(400, "You can't block yourself");
    tx(db, () => {
      db.prepare('INSERT OR IGNORE INTO blocks VALUES (?, ?, ?)').run(req.userId, other.id, now());
      sessions.withdrawPending(req.userId, other.id);
    });
    push(other.id, { type: 'update' });
    res.json({});
  });
  api.post('/users/:id/unblock', (req, res) => {
    db.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').run(req.userId, id(req.params.id));
    res.json({});
  });
  api.get('/report-reasons', (_req, res) => res.json(REPORT_REASONS));
  api.post('/users/:id/report', (req, res) => {
    const other = requireUser(id(req.params.id));
    if (other.id === req.userId) throw new HttpError(400, "You can't report yourself");
    const reason = oneOf(req.body.reason, 'Reason', REPORT_REASONS);
    const details = text(req.body.details, 'What happened', { min: 10, max: 2000 });
    if (reportsMade.blocked(req.userId, now())) throw new HttpError(429, 'You have sent several reports today. Try again tomorrow.');
    if (db.prepare('SELECT 1 FROM reports WHERE reporter_id = ? AND subject_id = ? AND resolved_at IS NULL').get(req.userId, other.id)) {
      throw new HttpError(409, 'You already reported this person. We are looking into it.');
    }
    db.prepare('INSERT INTO reports (reporter_id, subject_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(req.userId, other.id, reason, details, now());
    reportsMade.fail(req.userId, now());
    tellAdmins('A new report needs your attention');
    res.status(201).json({});
  });
  api.use('/admin', adminRoutes(db, { now, sessions, signOutEverywhere }));
  featureRoutes(api, {
    db, now, sessions, notify, push, requireContact, canContact, wrap, ai, iceServers,
    findSkillId: skillId, isOnline: (userId) => streams.has(userId),
  });

  // ---- Help requests ----
  api.get('/requests', (req, res) => {
    const mine = req.query.mine === '1';
    res.json(db.prepare(`SELECT r.id, r.title, r.details, r.minutes, r.minutes / 30 AS credits, r.status, r.created_at AS createdAt,
        k.id AS skillId, k.name AS skill, k.category, u.id AS userId, u.name AS userName, ${RATING},
        (SELECT COUNT(*) FROM sessions o WHERE o.request_id = r.id AND o.status = 'pending') AS offers,
        EXISTS (SELECT 1 FROM sessions o WHERE o.request_id = r.id AND o.teacher_id = :me AND o.status = 'pending') AS offered,
        EXISTS (SELECT 1 FROM user_skills us WHERE us.user_id = :me AND us.skill_id = r.skill_id AND us.kind = 'offer') AS canHelp
      FROM requests r JOIN skills k ON k.id = r.skill_id JOIN users u ON u.id = r.user_id
      WHERE ${mine ? 'r.user_id = :me' : `r.user_id <> :me AND r.status = 'open' AND NOT ${blockedEitherWay}`}
      ORDER BY ${mine ? "r.status = 'closed', " : 'canHelp DESC, '} r.id DESC LIMIT 100`).all({ me: req.userId }));
  });

  api.post('/requests', (req, res) => {
    requireContact(req.userId);
    const title = text(req.body.title, 'Title', { min: 5, max: 100 });
    const details = text(req.body.details, 'Details', { max: 1000 });
    const minutes = req.body.minutes;
    if (!MINUTES.includes(minutes)) throw new HttpError(400, 'Choose a session length');
    const open = db.prepare("SELECT COUNT(*) AS n FROM requests WHERE user_id = ? AND status = 'open'").get(req.userId).n;
    if (open >= 10) throw new HttpError(409, 'You have 10 open requests. Close one first.');
    if (sessions.balance(req.userId) < creditsFor(minutes)) {
      throw new HttpError(409, `This needs ${creditsFor(minutes)} credits and you have ${sessions.balance(req.userId)}. Teach someone to earn more.`);
    }
    const created = tx(db, () => db.prepare(`INSERT INTO requests (user_id, skill_id, title, details, minutes, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .run(req.userId, skillId(req.body.skill, req.body.category), title, details, minutes, now()));
    res.status(201).json({ id: Number(created.lastInsertRowid) });
  });

  api.post('/requests/:id/close', (req, res) => {
    const requestId = id(req.params.id);
    tx(db, () => {
      const changed = db.prepare("UPDATE requests SET status = 'closed' WHERE id = ? AND user_id = ? AND status = 'open'")
        .run(requestId, req.userId).changes;
      if (!changed) throw new HttpError(404, 'No open request found');
      sessions.declineOffers(requestId);
    });
    res.json({});
  });

  const place = (b) => text(b.place, 'Meeting link or place', { max: 300 });
  const note = (b) => text(b.note, 'Note', { max: 500 });

  api.post('/requests/:id/offer', (req, res) => {
    const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(id(req.params.id));
    if (!request || request.status !== 'open') throw new HttpError(404, 'This request is no longer open');
    if (request.user_id === req.userId) throw new HttpError(400, "You can't help with your own request");
    requireContact(req.userId, request.user_id);
    if (db.prepare("SELECT 1 FROM sessions WHERE request_id = ? AND teacher_id = ? AND status = 'pending'").get(request.id, req.userId)) {
      throw new HttpError(409, 'You already offered to help with this');
    }
    const created = sessions.create({
      learnerId: request.user_id, teacherId: req.userId, skillId: request.skill_id, requestId: request.id,
      proposedBy: req.userId, startsAt: req.body.startsAt, minutes: request.minutes, place: place(req.body), note: note(req.body),
    });
    res.status(201).json({ id: created });
  });

  // ---- Sessions ----
  api.get('/sessions', (req, res) => {
    sessions.settle();
    res.json(db.prepare(`SELECT s.id, s.status, s.starts_at AS startsAt, s.minutes, s.credits, s.place, s.note,
        s.learner_id = :me AS learning, s.proposed_by = :me AS proposedByMe, k.name AS skill, COALESCE(c.title, r.title) AS requestTitle, s.class_id AS classId,
        o.id AS otherId, o.name AS otherName,
        EXISTS (SELECT 1 FROM reviews v WHERE v.session_id = s.id AND v.reviewer_id = :me) AS reviewed
      FROM sessions s JOIN skills k ON k.id = s.skill_id LEFT JOIN requests r ON r.id = s.request_id LEFT JOIN classes c ON c.id = s.class_id
      JOIN users o ON o.id = CASE WHEN s.learner_id = :me THEN s.teacher_id ELSE s.learner_id END
      WHERE s.learner_id = :me OR s.teacher_id = :me ORDER BY s.starts_at DESC LIMIT 300`).all({ me: req.userId }));
  });

  api.post('/sessions', (req, res) => {
    const teacher = requireUser(id(req.body.teacherId));
    const skill = id(req.body.skillId);
    if (teacher.id === req.userId) throw new HttpError(400, "You can't book yourself");
    requireContact(req.userId, teacher.id);
    if (!teaches(teacher.id, skill)) throw new HttpError(400, `${teacher.name} doesn't teach that skill`);
    const created = sessions.create({
      learnerId: req.userId, teacherId: teacher.id, skillId: skill, proposedBy: req.userId,
      startsAt: req.body.startsAt, minutes: req.body.minutes, place: place(req.body), note: note(req.body),
    });
    res.status(201).json({ id: created });
  });

  api.post('/sessions/:id/review', (req, res) => {
    const sessionId = id(req.params.id);
    const { rating } = req.body;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Choose a rating from 1 to 5');
    const comment = text(req.body.comment, 'Comment', { max: 500 });
    tx(db, () => {
      const s = db.prepare('SELECT * FROM sessions WHERE id = ? AND (learner_id = ? OR teacher_id = ?)').get(sessionId, req.userId, req.userId);
      if (!s) throw new HttpError(404, 'Session not found');
      if (s.status !== 'completed') throw new HttpError(409, 'You can review a session once it is completed');
      if (db.prepare('SELECT 1 FROM reviews WHERE session_id = ? AND reviewer_id = ?').get(s.id, req.userId)) {
        throw new HttpError(409, 'You already reviewed this session');
      }
      const subject = s.learner_id === req.userId ? s.teacher_id : s.learner_id;
      db.prepare('INSERT INTO reviews (session_id, reviewer_id, subject_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(s.id, req.userId, subject, rating, comment, now());
      notify(subject, `${requireUser(req.userId).name} left you a ${rating}-star review`, `/people/${subject}`);
    });
    res.status(201).json({});
  });

  api.post('/sessions/:id/:action', (req, res) => {
    sessions.settle();
    const body = req.params.action === 'reschedule' ? { startsAt: req.body.startsAt, place: place(req.body) } : {};
    sessions.act(id(req.params.id), req.userId, req.params.action, body);
    if (req.params.action === 'dispute') tellAdmins('A session problem was reported');
    res.json({});
  });

  // ---- Credits ----
  api.get('/ledger', (req, res) => {
    sessions.settle();
    res.json(db.prepare(`SELECT l.id, l.amount, l.kind, l.created_at AS createdAt, k.name AS skill, o.name AS otherName
      FROM ledger l LEFT JOIN sessions s ON s.id = l.session_id LEFT JOIN skills k ON k.id = s.skill_id
      LEFT JOIN users o ON o.id = CASE WHEN s.learner_id = l.user_id THEN s.teacher_id ELSE s.learner_id END
      WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 200`).all(req.userId));
  });

  // ---- Messages ----
  api.get('/conversations', (req, res) => {
    res.json(db.prepare(`SELECT u.id, u.name, u.photo, m.body, m.created_at AS createdAt, m.sender_id = :me AS mine,
        (SELECT COUNT(*) FROM messages x WHERE x.sender_id = u.id AND x.recipient_id = :me AND x.read_at IS NULL) AS unread
      FROM (SELECT CASE WHEN sender_id = :me THEN recipient_id ELSE sender_id END AS other, MAX(id) AS last
        FROM messages WHERE sender_id = :me OR recipient_id = :me GROUP BY other) c
      JOIN messages m ON m.id = c.last JOIN users u ON u.id = c.other ORDER BY m.id DESC`).all({ me: req.userId }));
  });

  api.get('/messages/:id', (req, res) => {
    const other = requireUser(id(req.params.id));
    const before = req.query.before ? id(req.query.before) : Number.MAX_SAFE_INTEGER;
    const rows = db.prepare(`SELECT id, sender_id = :me AS mine, body, created_at AS createdAt FROM messages
      WHERE ((sender_id = :me AND recipient_id = :other) OR (sender_id = :other AND recipient_id = :me)) AND id < :before
      ORDER BY id DESC LIMIT ${MESSAGE_PAGE + 1}`).all({ me: req.userId, other: other.id, before });
    res.json({ user: { id: other.id, name: other.name, photo: other.photo }, canSend: canContact(req.userId, other.id), messages: rows.slice(0, MESSAGE_PAGE).reverse(), more: rows.length > MESSAGE_PAGE });
  });

  api.post('/messages/:id/read', (req, res) => {
    const { changes } = db.prepare('UPDATE messages SET read_at = ? WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL')
      .run(now(), req.userId, id(req.params.id));
    if (changes) push(req.userId, { type: 'update' });
    res.json({});
  });

  api.post('/messages/:id', (req, res) => {
    const other = requireUser(id(req.params.id));
    if (other.id === req.userId) throw new HttpError(400, "You can't message yourself");
    requireContact(req.userId, other.id);
    const body = text(req.body.body, 'Message', { min: 1, max: 2000 });
    const { lastInsertRowid } = db.prepare('INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?, ?, ?, ?)')
      .run(req.userId, other.id, body, now());
    push(other.id, { type: 'message', with: req.userId });
    push(req.userId, { type: 'message', with: other.id });
    res.status(201).json({ id: Number(lastInsertRowid) });
  });

  // ---- Notifications ----
  api.get('/notifications', (req, res) => {
    res.json(db.prepare(`SELECT id, body, link, created_at AS createdAt, read_at IS NOT NULL AS read
      FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30`).all(req.userId));
  });
  api.post('/notifications/read', (req, res) => {
    db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now(), req.userId);
    push(req.userId, { type: 'update' });
    res.json({});
  });

  api.use(() => { throw new HttpError(404, 'Not found'); });
  app.use('/api', api);

  // ---- The built frontend ----
  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    app.use(compression());
    // Built files have a hash in their name, so browsers can keep them. The page itself is always checked.
    app.use('/assets', express.static(join(staticDir, 'assets'), { immutable: true, maxAge: '1y' }), (_req, res) => res.sendStatus(404));
    app.use(express.static(staticDir, { index: false }));
    app.get('*', (_req, res) => res.sendFile('index.html', { root: staticDir, headers: { 'Cache-Control': 'no-cache' } }));
  }

  app.use((err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    const message = err instanceof HttpError ? err.message : status < 500 ? 'That request could not be read' : 'Something went wrong. Please try again.';
    res.status(status).json({ error: message });
  });

  app.locals.settle = () => { sessions.settle(); sessions.remind(); };
  app.locals.closeStreams = () => { for (const userId of streams.keys()) closeStreams(userId); };
  return app;
}
