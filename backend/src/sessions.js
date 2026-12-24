import { tx } from './db.js';
import { HttpError } from './util.js';

const HOUR = 60 * 60 * 1000;
export const MINUTES = [30, 60, 90, 120];
/** One credit buys 30 minutes. */
export const creditsFor = (minutes) => minutes / 30;
export const WELCOME_CREDITS = 4;
/** A finished session pays the teacher by itself after this long, unless the learner reports a problem. */
export const AUTO_COMPLETE_MS = 72 * HOUR;

const MAX_BONUSES = 5;

/** Which reminders are already too late for something this far away: 1 is the day before, 2 is the hour before. */
export const reminderStage = (startsIn) => (startsIn <= HOUR ? 2 : startsIn <= 24 * HOUR ? 1 : 0);
const until = (ms) => (ms > 90 * 60000 ? `in ${Math.round(ms / HOUR)} hours` : ms > 50 * 60000 ? 'in about an hour' : `in ${Math.max(1, Math.round(ms / 60000))} minutes`);

/** A skill many people want and few teach. */
export function scarceSkill(db, skillId) {
  const { wanted, taught } = db.prepare(`SELECT COALESCE(SUM(us.kind = 'want'), 0) AS wanted, COALESCE(SUM(us.kind = 'offer'), 0) AS taught
    FROM user_skills us JOIN users u ON u.id = us.user_id
    WHERE us.skill_id = ? AND u.verified_at IS NOT NULL AND u.suspended_at IS NULL AND u.deleted_at IS NULL`).get(skillId);
  return wanted >= 3 && wanted >= 3 * taught;
}

/**
 * Session lifecycle:
 *   pending  -> accepted | declined | cancelled | expired
 *   accepted -> completed | cancelled | disputed | pending (rescheduled)
 *   disputed -> completed | cancelled
 * Credits leave the learner on accept, and go to the teacher on complete or back on cancel/reschedule.
 */
export function sessionService(db, { now, notify }) {
  const get = (id) => db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  const nameOf = (id) => db.prepare('SELECT name FROM users WHERE id = ?').get(id).name;
  const skillOf = (id) => db.prepare('SELECT name FROM skills WHERE id = ?').get(id).name;
  const setStatus = (id, status) => db.prepare('UPDATE sessions SET status = ? WHERE id = ?').run(status, id);
  const otherId = (s, userId) => (s.learner_id === userId ? s.teacher_id : s.learner_id);
  const isHeld = (s) => s.status === 'accepted' || s.status === 'disputed';

  const balance = (userId) =>
    db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE user_id = ?').get(userId).n;

  function entry(userId, amount, kind, sessionId = null) {
    db.prepare('INSERT INTO ledger (user_id, amount, kind, session_id, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(userId, amount, kind, sessionId, now());
  }

  function release(s) {
    if (isHeld(s)) entry(s.learner_id, s.credits, 'refund', s.id);
  }

  function reopenRequest(s) {
    db.prepare("UPDATE requests SET status = 'open', session_id = NULL WHERE session_id = ? AND status = 'matched'")
      .run(s.id);
  }

  function checkTime(startsAt) {
    if (!Number.isSafeInteger(startsAt)) throw new HttpError(400, 'Choose a date and time');
    if (startsAt <= now()) throw new HttpError(400, 'Choose a time in the future');
    if (startsAt > now() + 180 * 24 * HOUR) throw new HttpError(400, 'Choose a time within the next 6 months');
  }

  function checkClash(userIds, startsAt, minutes, exceptId, viewerId, exceptClass = 0) {
    for (const userId of userIds) {
      const clash = db.prepare(`SELECT 1 FROM sessions WHERE status = 'accepted' AND id <> ?1
        AND COALESCE(class_id, 0) <> MAX(?5, 0.5) AND (learner_id = ?2 OR teacher_id = ?2) AND starts_at < ?3 AND starts_at + minutes * 60000 > ?4
        UNION ALL SELECT 1 FROM classes WHERE status = 'open' AND id <> ?5 AND teacher_id = ?2 AND starts_at < ?3 AND starts_at + minutes * 60000 > ?4`)
        .get(exceptId, userId, startsAt + minutes * 60000, startsAt, exceptClass);
      if (clash) {
        throw new HttpError(409, userId === viewerId
          ? 'You already have a session at that time'
          : `${nameOf(userId)} already has a session at that time`);
      }
    }
  }

  function create({ learnerId, teacherId, skillId, requestId = null, proposedBy, startsAt, minutes, place, note }) {
    checkTime(startsAt);
    if (!MINUTES.includes(minutes)) throw new HttpError(400, 'Choose a session length');
    const credits = creditsFor(minutes);
    if (proposedBy === learnerId && balance(learnerId) < credits) {
      throw new HttpError(409, `This session costs ${credits} credits and you have ${balance(learnerId)}. Teach someone to earn more.`);
    }
    return tx(db, () => {
      checkClash([learnerId, teacherId], startsAt, minutes, 0, proposedBy);
      const { lastInsertRowid } = db.prepare(`INSERT INTO sessions
        (learner_id, teacher_id, skill_id, request_id, proposed_by, starts_at, minutes, credits, place, note, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(learnerId, teacherId, skillId, requestId, proposedBy, startsAt, minutes, credits, place, note, now());
      const verb = proposedBy === learnerId ? 'asked you to teach them' : 'offered to teach you';
      notify(proposedBy === learnerId ? teacherId : learnerId, `${nameOf(proposedBy)} ${verb} ${skillOf(skillId)}`, '/sessions');
      return Number(lastInsertRowid);
    });
  }

  function complete(s) {
    setStatus(s.id, 'completed');
    entry(s.teacher_id, s.credits, 'earned', s.id);
    // One extra credit the first time someone teaches a skill that is in short supply.
    const bonuses = db.prepare(`SELECT COUNT(*) AS n, COALESCE(MAX(x.skill_id = ?), 0) AS same FROM ledger l JOIN sessions x ON x.id = l.session_id
      WHERE l.user_id = ? AND l.kind = 'bonus'`).get(s.skill_id, s.teacher_id);
    if (bonuses.n < MAX_BONUSES && !bonuses.same && scarceSkill(db, s.skill_id)) entry(s.teacher_id, 1, 'bonus', s.id);
  }

  const actions = {
    accept(s, me) {
      if (s.status !== 'pending') throw new HttpError(409, 'This session is no longer waiting for an answer');
      if (s.proposed_by === me) throw new HttpError(403, 'Only the other person can accept your proposal');
      if (s.starts_at <= now()) throw new HttpError(409, 'That time has passed. Suggest a new one.');
      checkClash([s.learner_id, s.teacher_id], s.starts_at, s.minutes, s.id, me);
      if (balance(s.learner_id) < s.credits) {
        throw new HttpError(409, s.learner_id === me
          ? `This session costs ${s.credits} credits and you have ${balance(me)}. Teach someone to earn more.`
          : `${nameOf(s.learner_id)} doesn't have enough credits right now`);
      }
      if (s.request_id) {
        const request = db.prepare('SELECT * FROM requests WHERE id = ?').get(s.request_id);
        if (request.status !== 'open' && request.session_id !== s.id) {
          throw new HttpError(409, 'This request already has a helper or was closed');
        }
        db.prepare("UPDATE requests SET status = 'matched', session_id = ? WHERE id = ?").run(s.id, s.request_id);
        declineOffers(s.request_id, s.id);
      }
      entry(s.learner_id, -s.credits, 'spent', s.id);
      setStatus(s.id, 'accepted');
      // Booked at short notice: a reminder straight after accepting would only be noise.
      db.prepare('UPDATE sessions SET reminded = ? WHERE id = ?').run(reminderStage(s.starts_at - now()), s.id);
      return 'accepted your session';
    },

    decline(s, me) {
      if (s.status !== 'pending' || s.proposed_by === me) throw new HttpError(409, "This session can't be declined");
      setStatus(s.id, 'declined');
      reopenRequest(s);
      return 'declined your session';
    },

    cancel(s, me) {
      const started = s.starts_at <= now();
      const allowed = s.status === 'pending'
        || (s.status === 'accepted' && (!started || me === s.teacher_id))
        || (s.status === 'disputed' && me === s.teacher_id);
      if (!allowed) {
        throw new HttpError(409, started && isHeld(s)
          ? 'This session has started. If it went wrong, report a problem instead.'
          : "This session can't be cancelled");
      }
      release(s);
      setStatus(s.id, 'cancelled');
      reopenRequest(s);
      return started && isHeld(s) ? 'cancelled the session and refunded your credits' : 'cancelled the session';
    },

    reschedule(s, me, body) {
      if (s.class_id) throw new HttpError(409, "A group class can't be moved. Leave it, or cancel it if you're the teacher.");
      if (!['pending', 'accepted'].includes(s.status) || (s.status === 'accepted' && s.starts_at <= now())) {
        throw new HttpError(409, "This session can't be moved");
      }
      checkTime(body.startsAt);
      checkClash([s.learner_id, s.teacher_id], body.startsAt, s.minutes, s.id, me);
      release(s);
      db.prepare("UPDATE sessions SET status = 'pending', proposed_by = ?, starts_at = ?, place = ? WHERE id = ?")
        .run(me, body.startsAt, body.place, s.id);
      return 'suggested a new time for your session';
    },

    complete(s, me) {
      if (me !== s.learner_id) throw new HttpError(403, 'Only the learner can confirm a session');
      if (!isHeld(s)) throw new HttpError(409, "This session can't be confirmed");
      if (s.starts_at > now()) throw new HttpError(409, "This session hasn't started yet");
      complete(s);
      return `confirmed your session. You earned ${s.credits} credits`;
    },

    dispute(s, me) {
      if (me !== s.learner_id) throw new HttpError(403, 'Only the learner can report a problem');
      if (s.status !== 'accepted' || s.starts_at > now()) throw new HttpError(409, "You can't report this session right now");
      setStatus(s.id, 'disputed');
      return 'reported a problem with your session. The credits are on hold';
    },
  };

  function declineOffers(requestId, exceptId = 0) {
    const others = db.prepare("SELECT * FROM sessions WHERE request_id = ? AND status = 'pending' AND id <> ?")
      .all(requestId, exceptId);
    for (const o of others) {
      setStatus(o.id, 'declined');
      notify(o.teacher_id, `${nameOf(o.learner_id)} is no longer looking for help with ${skillOf(o.skill_id)}`, '/sessions');
    }
  }

  function act(id, me, action, body = {}) {
    if (!Object.hasOwn(actions, action)) throw new HttpError(404, 'Not found');
    return tx(db, () => {
      const s = get(id);
      if (!s || (s.learner_id !== me && s.teacher_id !== me)) throw new HttpError(404, 'Session not found');
      const message = actions[action](s, me, body);
      notify(otherId(s, me), `${nameOf(me)} ${message} (${skillOf(s.skill_id)})`, '/sessions');
    });
  }

  /** An admin settles a reported session: the learner is refunded or the teacher is paid. */
  function resolve(id, outcome, adminId) {
    tx(db, () => {
      const s = get(id);
      if (s?.status !== 'disputed') throw new HttpError(409, 'This session has no open problem');
      if (s.learner_id === adminId || s.teacher_id === adminId) throw new HttpError(403, "You can't settle your own session");
      if (outcome === 'pay') complete(s);
      else { release(s); setStatus(s.id, 'cancelled'); reopenRequest(s); }
      const result = outcome === 'pay' ? `${nameOf(s.teacher_id)} was paid` : `${nameOf(s.learner_id)} was refunded`;
      for (const userId of [s.learner_id, s.teacher_id]) {
        notify(userId, `The problem with your ${skillOf(s.skill_id)} session was settled. ${result}`, '/sessions');
      }
    });
  }

  /** Takes a seat in a group class. The seat is an accepted session with the credits held. */
  function joinClass(c, learnerId) {
    tx(db, () => {
      const seats = db.prepare("SELECT learner_id AS id FROM sessions WHERE class_id = ? AND status IN ('accepted','disputed','completed')").all(c.id);
      if (seats.some((s) => s.id === learnerId)) throw new HttpError(409, 'You already have a seat');
      if (seats.length >= c.seats) throw new HttpError(409, 'This class is full');
      const credits = c.minutes / 60;
      if (balance(learnerId) < credits) throw new HttpError(409, `This class costs ${credits} credits and you have ${balance(learnerId)}. Teach someone to earn more.`);
      checkClash([learnerId], c.starts_at, c.minutes, 0, learnerId);
      const { lastInsertRowid } = db.prepare(`INSERT INTO sessions
        (learner_id, teacher_id, skill_id, proposed_by, starts_at, minutes, credits, place, note, status, created_at, class_id, reminded)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'accepted', ?, ?, ?)`)
        .run(learnerId, c.teacher_id, c.skill_id, learnerId, c.starts_at, c.minutes, credits, c.place, now(), c.id, reminderStage(c.starts_at - now()));
      entry(learnerId, -credits, 'spent', Number(lastInsertRowid));
      notify(c.teacher_id, `${nameOf(learnerId)} joined your class “${c.title}”`, '/classes');
    });
  }

  /** Call inside a transaction. */
  function cancelClass(c) {
    db.prepare("UPDATE classes SET status = 'cancelled' WHERE id = ?").run(c.id);
    for (const s of db.prepare("SELECT * FROM sessions WHERE class_id = ? AND status = 'accepted'").all(c.id)) {
      release(s);
      setStatus(s.id, 'cancelled');
      notify(s.learner_id, `The class “${c.title}” was cancelled. Your credits are back`, '/classes');
    }
  }

  /** Withdraws unanswered proposals between two people, quietly. */
  function withdrawPending(a, b) {
    db.prepare(`UPDATE sessions SET status = 'cancelled' WHERE status = 'pending'
      AND ((learner_id = ? AND teacher_id = ?) OR (learner_id = ? AND teacher_id = ?))`).run(a, b, b, a);
  }

  /** Winds up everything open for someone leaving. Call inside a transaction, before removing their name. */
  function endAll(userId) {
    const open = db.prepare(`SELECT * FROM sessions WHERE (learner_id = ? OR teacher_id = ?)
      AND status IN ('pending','accepted','disputed')`).all(userId, userId);
    for (const s of open) {
      const what = `Your ${skillOf(s.skill_id)} session with ${nameOf(userId)}`;
      if (isHeld(s) && s.starts_at <= now() && s.learner_id === userId) {
        complete(s);
        notify(s.teacher_id, `${what} was closed because they left. You earned ${s.credits} credits`, '/credits');
      } else {
        release(s);
        setStatus(s.id, 'cancelled');
        reopenRequest(s);
        notify(otherId(s, userId), `${what} was cancelled because they are no longer available`, '/sessions');
      }
    }
    db.prepare("UPDATE requests SET status = 'closed' WHERE user_id = ? AND status = 'open'").run(userId);
    db.prepare("UPDATE classes SET status = 'cancelled' WHERE teacher_id = ? AND status = 'open'").run(userId);
    db.prepare("UPDATE instant_requests SET status = 'ended' WHERE user_id = ? AND status = 'open'").run(userId);
    for (const { circle_id: circle } of db.prepare("SELECT m.circle_id FROM circle_members m JOIN circles c ON c.id = m.circle_id WHERE m.user_id = ? AND c.status <> 'ended'").all(userId)) {
      db.prepare("UPDATE circles SET status = 'ended' WHERE id = ?").run(circle);
      for (const o of db.prepare('SELECT user_id AS id FROM circle_members WHERE circle_id = ? AND user_id <> ?').all(circle, userId)) {
        notify(o.id, 'Your skill circle ended because someone left', '/circles');
      }
    }
  }

  /** Tells people about confirmed sessions a day and an hour before they start, once each. */
  function remind() {
    const wants = (userId) => db.prepare('SELECT reminders FROM users WHERE id = ?').get(userId).reminders;
    const tell = (userId, body, link) => { if (wants(userId)) notify(userId, body, link); };
    const soon = (table, status) => db.prepare(`SELECT * FROM ${table} WHERE status = '${status}' AND reminded < 2 AND starts_at > ?1
      AND starts_at <= ?1 + CASE reminded WHEN 0 THEN ${24 * HOUR} ELSE ${HOUR} END`).all(now());
    const done = (table, row) => db.prepare(`UPDATE ${table} SET reminded = ? WHERE id = ?`).run(reminderStage(row.starts_at - now()), row.id);
    const sessionsDue = soon('sessions', 'accepted'), classesDue = soon('classes', 'open');
    if (!sessionsDue.length && !classesDue.length) return;
    tx(db, () => {
      for (const s of sessionsDue) {
        done('sessions', s);
        const when = until(s.starts_at - now());
        if (s.class_id) {
          tell(s.learner_id, `Your class “${db.prepare('SELECT title FROM classes WHERE id = ?').get(s.class_id).title}” starts ${when}`, '/classes');
          continue;
        }
        for (const userId of [s.learner_id, s.teacher_id]) tell(userId, `Your ${skillOf(s.skill_id)} session with ${nameOf(otherId(s, userId))} starts ${when}`, '/sessions');
      }
      // The teacher hears once for the class, not once for every seat.
      for (const c of classesDue) {
        done('classes', c);
        const { n } = db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE class_id = ? AND status = 'accepted'").get(c.id);
        if (n) tell(c.teacher_id, `Your class “${c.title}” starts ${until(c.starts_at - now())}, with ${n} ${n === 1 ? 'learner' : 'learners'}`, '/classes');
      }
    });
  }

  /** Expires unanswered proposals and pays out finished sessions nobody confirmed. */
  function settle() {
    tx(db, () => {
      for (const s of db.prepare("SELECT * FROM sessions WHERE status = 'pending' AND starts_at <= ?").all(now())) {
        setStatus(s.id, 'expired');
        reopenRequest(s);
        notify(s.proposed_by, `Your ${skillOf(s.skill_id)} session with ${nameOf(otherId(s, s.proposed_by))} expired without an answer`, '/sessions');
      }
      const due = db.prepare("SELECT * FROM sessions WHERE status = 'accepted' AND starts_at + minutes * 60000 + ? <= ?")
        .all(AUTO_COMPLETE_MS, now());
      for (const s of due) {
        complete(s);
        notify(s.teacher_id, `You earned ${s.credits} credits for teaching ${skillOf(s.skill_id)}`, '/credits');
      }
    });
  }

  return { create, act, settle, remind, balance, entry, declineOffers, resolve, withdrawPending, endAll, checkTime, checkClash, joinClass, cancelClass };
}
