import { randomBytes } from 'node:crypto';
import { tx } from './db.js';
import { HttpError, id, oneOf, text } from './util.js';
import { reminderStage, scarceSkill } from './sessions.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
export const INSTANT_MS = 10 * MINUTE;
export const AI_LIMIT = 10;
export const SEAT_LIMIT = 10;
/** The built-in call links everyone directly, which stops working well beyond this many people. */
const CALL_PEOPLE = 6;

/** Skill circles, instant help, group classes, the demand board, skill passports, calls and the AI helper. */
export function featureRoutes(api, ctx) {
  const { db, now, sessions, notify, push, isOnline, requireContact, canContact, findSkillId, ai, iceServers, wrap } = ctx;
  const nameOf = (userId) => db.prepare('SELECT name FROM users WHERE id = ?').get(userId).name;
  const personOf = (userId) => db.prepare('SELECT id, name, photo FROM users WHERE id = ?').get(userId);
  const has = (userId, skillId, kind) => db.prepare('SELECT 1 FROM user_skills WHERE user_id = ? AND skill_id = ? AND kind = ?').get(userId, skillId, kind);
  const blocked = `EXISTS (SELECT 1 FROM blocks WHERE (blocker_id = :me AND blocked_id = u.id) OR (blocker_id = u.id AND blocked_id = :me))`;
  const active = 'u.suspended_at IS NULL AND u.deleted_at IS NULL';

  // ---- Skill circles: A teaches B, B teaches C, C teaches A ----
  const reach = (mine, theirs, order) => db.prepare(`SELECT them.user_id AS userId, them.skill_id AS skillId
    FROM user_skills mine JOIN user_skills them ON them.skill_id = mine.skill_id AND them.kind = '${theirs}'
    JOIN users u ON u.id = them.user_id
    WHERE mine.user_id = ? AND mine.kind = '${mine}' AND u.id <> mine.user_id AND u.verified_at IS NOT NULL AND ${active}
    ORDER BY them.user_id ${order} LIMIT 60`);
  const wantersOf = reach('offer', 'want', 'DESC');
  const teachersOf = reach('want', 'offer', 'DESC');

  function suggest(me) {
    const teachesMe = new Map(teachersOf.all(me).map((r) => [r.userId, r.skillId]));
    if (!teachesMe.size) return [];
    const taken = new Set(db.prepare(`SELECT group_concat(user_id) AS ids FROM (SELECT circle_id, user_id FROM circle_members
      WHERE circle_id IN (SELECT m.circle_id FROM circle_members m JOIN circles c ON c.id = m.circle_id WHERE m.user_id = ? AND c.status <> 'ended')
      ORDER BY user_id) GROUP BY circle_id`).all(me).map((r) => key(r.ids.split(',').map(Number))));
    const cache = new Map();
    const next = (u) => { if (!cache.has(u)) cache.set(u, wantersOf.all(u)); return cache.get(u); };
    const found = [];
    let steps = 0;
    const walk = (path, size) => {
      const last = path.at(-1);
      for (const { userId, skillId } of next(last.userId)) {
        if (found.length >= 6 || ++steps > 20000) return;
        if (path.some((p) => p.userId === userId)) continue;
        const longer = [...path.slice(0, -1), { ...last, skillId }, { userId }];
        if (longer.length < size) { walk(longer, size); continue; }
        if (!teachesMe.has(userId)) continue;
        longer.at(-1).skillId = teachesMe.get(userId);
        const people = longer.map((p) => p.userId);
        if (taken.has(key(people)) || !allGetAlong(people)) continue;
        taken.add(key(people));
        found.push(longer);
      }
    };
    walk([{ userId: me }], 3);
    if (found.length < 6) walk([{ userId: me }], 4);
    return found.map((members) => members.map(describe));
  }
  const key = (ids) => [...ids].sort((a, b) => a - b).join();
  const allGetAlong = (people) => people.every((a, i) => people.slice(i + 1).every((b) => canContact(a, b)));
  const describe = ({ userId, skillId }) => ({ userId, name: nameOf(userId), photo: personOf(userId).photo, skillId, skill: db.prepare('SELECT name FROM skills WHERE id = ?').get(skillId).name });

  api.get('/circles', (req, res) => {
    const mine = db.prepare(`SELECT c.id, c.status FROM circles c JOIN circle_members m ON m.circle_id = c.id
      WHERE m.user_id = ? AND c.status <> 'ended' ORDER BY c.id DESC`).all(req.userId);
    const members = db.prepare('SELECT user_id AS userId, skill_id AS skillId, accepted FROM circle_members WHERE circle_id = ? ORDER BY position');
    res.json({
      mine: mine.map((c) => ({ ...c, members: members.all(c.id).map((m) => ({ ...describe(m), accepted: m.accepted })) })),
      suggestions: suggest(req.userId),
    });
  });

  api.post('/circles', (req, res) => {
    const list = Array.isArray(req.body.members) ? req.body.members.map((m) => ({ userId: id(m?.userId), skillId: id(m?.skillId) })) : [];
    const people = list.map((m) => m.userId);
    if (![3, 4].includes(list.length) || people[0] !== req.userId || new Set(people).size !== list.length) throw new HttpError(400, 'A circle needs 3 or 4 different people');
    requireContact(req.userId);
    const valid = list.every((m, i) => has(m.userId, m.skillId, 'offer') && has(list[(i + 1) % list.length].userId, m.skillId, 'want'));
    if (!valid || !allGetAlong(people)) throw new HttpError(409, 'This circle no longer fits. Someone changed their skills.');
    const circleId = tx(db, () => {
      const open = db.prepare("SELECT COUNT(*) AS n FROM circles WHERE created_by = ? AND status = 'open'").get(req.userId).n;
      if (open >= 3) throw new HttpError(409, 'You have 3 circles waiting for answers. Leave one first.');
      const same = db.prepare(`SELECT 1 FROM circles c WHERE c.status <> 'ended' AND (SELECT COUNT(*) FROM circle_members WHERE circle_id = c.id) = ${people.length}
        AND (SELECT COUNT(*) FROM circle_members WHERE circle_id = c.id AND user_id IN (${people.join()})) = ${people.length}`).get();
      if (same) throw new HttpError(409, 'This circle already exists');
      const created = Number(db.prepare("INSERT INTO circles (created_by, status, created_at) VALUES (?, 'open', ?)").run(req.userId, now()).lastInsertRowid);
      list.forEach((m, i) => db.prepare('INSERT INTO circle_members VALUES (?, ?, ?, ?, ?)').run(created, i, m.userId, m.skillId, i === 0 ? 1 : 0));
      for (const p of people.slice(1)) notify(p, `${nameOf(req.userId)} invited you to a skill circle of ${list.length}`, '/circles');
      return created;
    });
    res.status(201).json({ id: circleId });
  });

  api.post('/circles/:id/:answer', (req, res) => {
    const circleId = id(req.params.id);
    const answer = oneOf(req.params.answer, 'Answer', ['accept', 'leave']);
    if (answer === 'accept') requireContact(req.userId);
    tx(db, () => {
      const circle = db.prepare(`SELECT c.status, m.accepted FROM circles c JOIN circle_members m ON m.circle_id = c.id
        WHERE c.id = ? AND m.user_id = ? AND c.status <> 'ended'`).get(circleId, req.userId);
      if (!circle) throw new HttpError(404, 'Circle not found');
      const others = db.prepare('SELECT user_id AS id, accepted FROM circle_members WHERE circle_id = ? AND user_id <> ?').all(circleId, req.userId);
      if (answer === 'leave') {
        db.prepare("UPDATE circles SET status = 'ended' WHERE id = ?").run(circleId);
        for (const o of others) notify(o.id, `${nameOf(req.userId)} left your skill circle, so it has ended`, '/circles');
        return;
      }
      if (circle.accepted) throw new HttpError(409, 'You already joined this circle');
      db.prepare('UPDATE circle_members SET accepted = 1 WHERE circle_id = ? AND user_id = ?').run(circleId, req.userId);
      if (others.every((o) => o.accepted)) {
        db.prepare("UPDATE circles SET status = 'active' WHERE id = ?").run(circleId);
        for (const o of [...others, { id: req.userId }]) notify(o.id, 'Everyone joined your skill circle. Book your session', '/circles');
      } else for (const o of others) push(o.id, { type: 'update' });
    });
    res.json({});
  });

  // ---- Instant help: the first online teacher to accept starts a 30-minute session ----
  const fresh = () => now() - INSTANT_MS;
  const endStale = () => db.prepare("UPDATE instant_requests SET status = 'ended' WHERE status = 'open' AND created_at <= ?").run(fresh());
  const helpers = db.prepare(`SELECT u.id FROM user_skills us JOIN users u ON u.id = us.user_id
    WHERE us.skill_id = :skill AND us.kind = 'offer' AND u.id <> :me AND u.instant_help = 1 AND ${active} AND NOT ${blocked}`);

  api.get('/instant', (req, res) => {
    endStale();
    const mine = db.prepare(`SELECT i.id, i.topic, k.name AS skill, i.created_at + ${INSTANT_MS} AS endsAt FROM instant_requests i
      JOIN skills k ON k.id = i.skill_id WHERE i.user_id = ? AND i.status = 'open'`).get(req.userId) ?? null;
    const forMe = db.prepare(`SELECT i.id, i.topic, k.name AS skill, u.id AS userId, u.name AS userName, i.created_at + ${INSTANT_MS} AS endsAt
      FROM instant_requests i JOIN skills k ON k.id = i.skill_id JOIN users u ON u.id = i.user_id
      WHERE i.status = 'open' AND u.id <> :me AND ${active} AND NOT ${blocked}
        AND EXISTS (SELECT 1 FROM user_skills WHERE user_id = :me AND skill_id = i.skill_id AND kind = 'offer')
        AND EXISTS (SELECT 1 FROM users WHERE id = :me AND instant_help = 1) ORDER BY i.id LIMIT 5`).all({ me: req.userId });
    res.json({ mine, forMe });
  });

  api.post('/instant', (req, res) => {
    requireContact(req.userId);
    endStale();
    const topic = text(req.body.topic, 'What you need', { min: 5, max: 200 });
    if (sessions.balance(req.userId) < 1) throw new HttpError(409, 'Instant help costs 1 credit and you have none. Teach someone to earn more.');
    if (db.prepare("SELECT 1 FROM instant_requests WHERE user_id = ? AND status = 'open'").get(req.userId)) throw new HttpError(409, 'You are already asking for help');
    const skill = findSkillId(req.body.skill, req.body.category);
    db.prepare("INSERT INTO instant_requests (user_id, skill_id, topic, status, created_at) VALUES (?, ?, ?, 'open', ?)").run(req.userId, skill, topic, now());
    const online = helpers.all({ skill, me: req.userId }).filter((h) => isOnline(h.id));
    for (const h of online) push(h.id, { type: 'update' });
    push(req.userId, { type: 'update' });
    res.status(201).json({ online: online.length });
  });

  api.post('/instant/:id/cancel', (req, res) => {
    const { changes } = db.prepare("UPDATE instant_requests SET status = 'ended' WHERE id = ? AND user_id = ? AND status = 'open'").run(id(req.params.id), req.userId);
    if (!changes) throw new HttpError(404, 'This request is no longer open');
    const { skill_id: skill } = db.prepare('SELECT skill_id FROM instant_requests WHERE id = ?').get(id(req.params.id));
    for (const h of helpers.all({ skill, me: req.userId })) push(h.id, { type: 'update' });
    res.json({});
  });

  api.post('/instant/:id/accept', (req, res) => {
    endStale();
    const instant = db.prepare("SELECT * FROM instant_requests WHERE id = ? AND status = 'open'").get(id(req.params.id));
    if (!instant || instant.user_id === req.userId) throw new HttpError(409, 'Someone else got there first, or the request ended');
    if (!has(req.userId, instant.skill_id, 'offer')) throw new HttpError(403, "You don't teach this skill");
    requireContact(req.userId, instant.user_id);
    // Asking for instant help is the learner's agreement, so the session is accepted for them straight away.
    const sessionId = sessions.create({
      learnerId: instant.user_id, teacherId: req.userId, skillId: instant.skill_id, proposedBy: req.userId,
      startsAt: now() + MINUTE, minutes: 30, place: '', note: instant.topic,
    });
    try {
      sessions.act(sessionId, instant.user_id, 'accept');
    } catch (err) {
      sessions.act(sessionId, req.userId, 'cancel');
      throw err;
    }
    db.prepare("UPDATE instant_requests SET status = 'matched', session_id = ? WHERE id = ?").run(sessionId, instant.id);
    push(instant.user_id, { type: 'instant', room: `s${sessionId}`, name: nameOf(req.userId) });
    for (const h of helpers.all({ skill: instant.skill_id, me: req.userId })) push(h.id, { type: 'update' });
    res.json({ room: `s${sessionId}` });
  });

  // ---- Group classes: each seat is an ordinary session, so credits, problems and reviews work the same ----
  const SEATED = "('accepted','disputed','completed')";
  api.get('/classes', (req, res) => {
    res.json(db.prepare(`SELECT c.id, c.title, c.details, c.starts_at AS startsAt, c.minutes, c.minutes / 60 AS credits, c.seats, c.status,
        k.name AS skill, k.category, u.id AS teacherId, u.name AS teacherName, u.id = :me AS mine,
        (SELECT ROUND(AVG(rating), 1) FROM reviews WHERE subject_id = u.id) AS rating, (SELECT COUNT(*) FROM reviews WHERE subject_id = u.id) AS reviewCount,
        (SELECT COUNT(*) FROM sessions s WHERE s.class_id = c.id AND s.status IN ${SEATED}) AS taken,
        (SELECT s.id FROM sessions s WHERE s.class_id = c.id AND s.learner_id = :me AND s.status IN ${SEATED}) AS mySession,
        CASE WHEN u.id = :me OR EXISTS (SELECT 1 FROM sessions s WHERE s.class_id = c.id AND s.learner_id = :me AND s.status IN ${SEATED}) THEN c.place ELSE '' END AS place
      FROM classes c JOIN skills k ON k.id = c.skill_id JOIN users u ON u.id = c.teacher_id
      WHERE c.status = 'open' AND c.starts_at + c.minutes * 60000 > :now AND ${active} AND NOT ${blocked}
      ORDER BY c.starts_at LIMIT 100`).all({ me: req.userId, now: now() }));
  });

  api.post('/classes', (req, res) => {
    requireContact(req.userId);
    const b = req.body;
    const title = text(b.title, 'Title', { min: 5, max: 100 });
    const details = text(b.details, 'Details', { max: 1000 });
    const place = text(b.place, 'Meeting link or place', { max: 300 });
    if (![60, 120].includes(b.minutes)) throw new HttpError(400, 'Choose a length');
    if (!Number.isInteger(b.seats) || b.seats < 2) throw new HttpError(400, 'A class needs at least 2 seats');
    if (b.seats > SEAT_LIMIT) throw new HttpError(400, `A class can have up to ${SEAT_LIMIT} seats`);
    if (b.seats + 1 > CALL_PEOPLE && !place) throw new HttpError(400, `Built-in video works for up to ${CALL_PEOPLE} people. Add a meeting link or place for a bigger class.`);
    if (!has(req.userId, id(b.skillId), 'offer')) throw new HttpError(400, 'Add this skill to the ones you teach first');
    sessions.checkTime(b.startsAt);
    const created = tx(db, () => {
      sessions.checkClash([req.userId], b.startsAt, b.minutes, 0, req.userId);
      return db.prepare(`INSERT INTO classes (teacher_id, skill_id, title, details, starts_at, minutes, seats, place, status, created_at, reminded)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`).run(req.userId, b.skillId, title, details, b.startsAt, b.minutes, b.seats, place, now(), reminderStage(b.startsAt - now()));
    });
    res.status(201).json({ id: Number(created.lastInsertRowid) });
  });

  api.post('/classes/:id/join', (req, res) => {
    const c = db.prepare("SELECT * FROM classes WHERE id = ? AND status = 'open'").get(id(req.params.id));
    if (!c || c.starts_at <= now()) throw new HttpError(404, 'This class is no longer open');
    if (c.teacher_id === req.userId) throw new HttpError(400, "You're teaching this class");
    requireContact(req.userId, c.teacher_id);
    sessions.joinClass(c, req.userId);
    res.status(201).json({});
  });

  api.post('/classes/:id/cancel', (req, res) => {
    tx(db, () => {
      const c = db.prepare("SELECT * FROM classes WHERE id = ? AND teacher_id = ? AND status = 'open'").get(id(req.params.id), req.userId);
      if (!c) throw new HttpError(404, 'Class not found');
      if (c.starts_at <= now()) throw new HttpError(409, 'This class has started. Refund people from your sessions instead.');
      sessions.cancelClass(c);
    });
    res.json({});
  });

  // ---- Demand board ----
  api.get('/demand', (req, res) => {
    const rows = db.prepare(`SELECT k.id, k.name, k.category,
        SUM(us.kind = 'want') AS wanted, SUM(us.kind = 'offer') AS taught, MAX(us.user_id = :me AND us.kind = 'offer') AS mine
      FROM user_skills us JOIN skills k ON k.id = us.skill_id JOIN users u ON u.id = us.user_id
      WHERE u.verified_at IS NOT NULL AND ${active} GROUP BY k.id HAVING wanted > 0
      ORDER BY wanted - taught DESC, wanted DESC, k.name LIMIT 50`).all({ me: req.userId });
    res.json(rows.map((r) => ({ ...r, bonus: scarceSkill(db, r.id) })));
  });

  // ---- Skill passport: a public page built only from completed sessions ----
  api.put('/me/passport', (req, res) => {
    const current = db.prepare('SELECT name, passport FROM users WHERE id = ?').get(req.userId);
    let slug = null;
    if (req.body.on) {
      const base = current.name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'student';
      slug = current.passport ?? `${base}-${randomBytes(4).toString('hex')}`;
    }
    db.prepare('UPDATE users SET passport = ? WHERE id = ?').run(slug, req.userId);
    res.json({ passport: slug });
  });

  // ---- Calls: this server only introduces the browsers. Video and drawings go straight between them. ----
  function room(roomKey, me) {
    const match = /^([sc])(\d{1,15})$/.exec(roomKey);
    if (!match) throw new HttpError(404, 'Call not found');
    const n = Number(match[2]);
    let info, people;
    if (match[1] === 's') {
      info = db.prepare(`SELECT s.learner_id, s.teacher_id, s.starts_at, s.minutes, k.name AS title FROM sessions s JOIN skills k ON k.id = s.skill_id
        WHERE s.id = ? AND s.class_id IS NULL AND s.status IN ('accepted','completed')`).get(n);
      people = info && [info.learner_id, info.teacher_id];
    } else {
      info = db.prepare("SELECT teacher_id, starts_at, minutes, title FROM classes WHERE id = ? AND status = 'open'").get(n);
      people = info && [info.teacher_id, ...db.prepare("SELECT learner_id AS id FROM sessions WHERE class_id = ? AND status IN ('accepted','completed')").all(n).map((r) => r.id)];
    }
    if (!people?.includes(me)) throw new HttpError(404, 'Call not found');
    if (people.length > CALL_PEOPLE) throw new HttpError(409, 'This class is too big for built-in video. Use its meeting link.');
    const opens = info.starts_at - 15 * MINUTE;
    if (now() < opens) throw new HttpError(409, 'The call opens 15 minutes before the start');
    if (now() > info.starts_at + (info.minutes + 60) * MINUTE) throw new HttpError(409, 'This call has ended');
    return { title: info.title, startsAt: info.starts_at, minutes: info.minutes, people };
  }
  api.get('/rooms/:room', (req, res) => {
    const { people, ...info } = room(req.params.room, req.userId);
    res.json({ ...info, me: req.userId, people: people.map(personOf), iceServers });
  });
  api.post('/rooms/:room/signal', (req, res) => {
    const { people } = room(req.params.room, req.userId);
    const data = req.body.data;
    if (!data || typeof data !== 'object') throw new HttpError(400, 'Nothing to send');
    for (const p of people) push(p, { type: 'signal', room: req.params.room, from: req.userId, data });
    res.json({});
  });

  // ---- AI helper ----
  const month = () => now() - 30 * DAY;
  const used = (userId) => db.prepare('SELECT COUNT(*) AS n FROM ai_uses WHERE user_id = ? AND created_at > ?').get(userId, month()).n;
  const aiLeft = (userId) => Math.max(0, AI_LIMIT - used(userId));
  const mySession = (req) => {
    const s = db.prepare(`SELECT s.*, k.name AS skill, r.title AS request, r.details AS request_details FROM sessions s JOIN skills k ON k.id = s.skill_id
      LEFT JOIN requests r ON r.id = s.request_id WHERE s.id = ? AND (s.learner_id = ? OR s.teacher_id = ?)`).get(id(req.params.id), req.userId, req.userId);
    if (!s) throw new HttpError(404, 'Session not found');
    return s;
  };
  api.get('/sessions/:id/notes', (req, res) => {
    const s = mySession(req);
    res.json({ enabled: Boolean(ai), left: aiLeft(req.userId), notes: db.prepare('SELECT kind, body, created_at AS createdAt FROM session_notes WHERE session_id = ?').all(s.id) });
  });
  api.post('/sessions/:id/ai/:kind', wrap(async (req, res) => {
    const kind = oneOf(req.params.kind, 'Kind', ['plan', 'recap']);
    if (!ai) throw new HttpError(503, "The AI helper isn't set up yet");
    const s = mySession(req);
    const input = kind === 'plan' ? text(req.body.input, 'Goal', { max: 500 }) : text(req.body.input, 'Notes', { min: 20, max: 5000 });
    if (!['accepted', 'completed'].includes(s.status)) throw new HttpError(409, 'Available once the session is accepted');
    if (aiLeft(req.userId) < 1) throw new HttpError(403, `You used all ${AI_LIMIT} AI helps for these 30 days`);
    const level = db.prepare("SELECT level FROM user_skills WHERE user_id = ? AND skill_id = ? AND kind = 'want'").get(s.learner_id, s.skill_id)?.level;
    // Counted first so several requests at once can't pass the limit; given back if it fails.
    const use = db.prepare('INSERT INTO ai_uses (user_id, created_at) VALUES (?, ?)').run(req.userId, now()).lastInsertRowid;
    let body;
    try {
      // Names, emails and messages are never sent.
      body = await ai(kind, kind === 'plan'
        ? { skill: s.skill, learnerLevel: level ?? 'unknown', minutes: s.minutes, request: s.request ?? undefined, requestDetails: s.request_details || undefined, bookingNote: s.note || undefined, goal: input || undefined }
        : { skill: s.skill, learnerLevel: level ?? 'unknown', notes: input });
    } catch (err) {
      db.prepare('DELETE FROM ai_uses WHERE id = ?').run(use);
      throw err;
    }
    db.prepare('INSERT OR REPLACE INTO session_notes VALUES (?, ?, ?, ?)').run(s.id, kind, body, now());
    push(s.learner_id, { type: 'update' });
    push(s.teacher_id, { type: 'update' });
    res.json({ body, left: aiLeft(req.userId) });
  }));
}

/** The public passport page. Needs no sign-in, so it shows only what its owner chose to publish. */
export function passportRoute(api, { db }) {
  api.get('/passport/:slug', (req, res) => {
    const u = db.prepare(`SELECT u.id, u.name, u.photo, u.bio, u.created_at AS joinedAt, c.name AS college,
        (SELECT ROUND(AVG(rating), 1) FROM reviews WHERE subject_id = u.id) AS rating, (SELECT COUNT(*) FROM reviews WHERE subject_id = u.id) AS reviewCount
      FROM users u LEFT JOIN colleges c ON c.id = u.college_id WHERE u.passport = ? AND u.suspended_at IS NULL AND u.deleted_at IS NULL`).get(req.params.slug);
    if (!u) throw new HttpError(404, 'This passport is private or no longer exists');
    const skills = db.prepare(`SELECT k.name, COUNT(DISTINCT COALESCE('c' || s.class_id, 's' || s.id)) AS sessions, COUNT(DISTINCT s.learner_id) AS learners,
        (SELECT SUM(minutes) FROM (SELECT x.minutes FROM sessions x WHERE x.teacher_id = s.teacher_id AND x.skill_id = s.skill_id AND x.status = 'completed'
          GROUP BY COALESCE('c' || x.class_id, 's' || x.id))) AS minutes
      FROM sessions s JOIN skills k ON k.id = s.skill_id WHERE s.teacher_id = ? AND s.status = 'completed' GROUP BY s.skill_id ORDER BY minutes DESC`).all(u.id);
    const learners = db.prepare("SELECT COUNT(DISTINCT learner_id) AS n FROM sessions WHERE teacher_id = ? AND status = 'completed'").get(u.id).n;
    // Reviewers wrote for members, so their names stay off the public page.
    const reviews = db.prepare(`SELECT r.id, r.rating, r.comment, k.name AS skill, r.created_at AS createdAt FROM reviews r JOIN sessions s ON s.id = r.session_id
      JOIN skills k ON k.id = s.skill_id WHERE r.subject_id = ? AND s.teacher_id = r.subject_id AND r.comment <> '' ORDER BY r.rating DESC, r.id DESC LIMIT 6`).all(u.id);
    const { id: _, ...shown } = u;
    res.json({ ...shown, learners, skills, reviews });
  });
}
