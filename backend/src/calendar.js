import { HttpError, id } from './util.js';

const MINUTE = 60 * 1000;
const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escape = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');

/** Calendar lines hold at most 75 bytes; longer ones continue after a space. Never splits a character. */
function fold(line) {
  const lines = [''];
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 73) { lines.push(''); size = 0; }
    lines[lines.length - 1] += char;
    size += bytes;
  }
  return lines.join('\r\n ');
}

export function calendarFile({ uid, title, details, place, url, startsAt, minutes }, now) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SkillBridge//Sessions//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(startsAt)}`, `DTEND:${stamp(startsAt + minutes * MINUTE)}`,
    `SUMMARY:${escape(title)}`, `DESCRIPTION:${escape(details)}`, `LOCATION:${escape(place)}`, `URL:${url}`, 'STATUS:CONFIRMED',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escape(title)}`, 'TRIGGER:-PT15M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}

/** A file any calendar app can open, for people with a place in the session or class. */
export function calendarRoutes(api, { db, now, appUrl }) {
  const host = new URL(appUrl).hostname;
  const send = (res, name, event) => res.attachment(`${name}.ics`).type('text/calendar; charset=utf-8').send(calendarFile(event, now()));

  api.get('/sessions/:id/calendar', (req, res) => {
    const s = db.prepare(`SELECT s.*, k.name AS skill, c.title, o.name AS other FROM sessions s JOIN skills k ON k.id = s.skill_id
      LEFT JOIN classes c ON c.id = s.class_id JOIN users o ON o.id = CASE WHEN s.learner_id = :me THEN s.teacher_id ELSE s.learner_id END
      WHERE s.id = :id AND s.status = 'accepted' AND (s.learner_id = :me OR s.teacher_id = :me)`).get({ id: id(req.params.id), me: req.userId });
    if (!s) throw new HttpError(404, 'Only confirmed sessions can go in your calendar');
    const learning = s.learner_id === req.userId;
    const call = `${appUrl}/call/${s.class_id ? `c${s.class_id}` : `s${s.id}`}`;
    send(res, `skillbridge-session-${s.id}`, {
      uid: `session-${s.id}@${host}`, title: s.title ?? `${learning ? 'Learning' : 'Teaching'} ${s.skill} with ${s.other}`,
      details: `${s.note ? `${s.note}\n\n` : ''}See or change this session: ${appUrl}/sessions`,
      place: s.place || call, url: `${appUrl}/sessions`, startsAt: s.starts_at, minutes: s.minutes,
    });
  });

  api.get('/classes/:id/calendar', (req, res) => {
    const c = db.prepare(`SELECT c.* FROM classes c WHERE c.id = :id AND c.status = 'open' AND (c.teacher_id = :me
      OR EXISTS (SELECT 1 FROM sessions s WHERE s.class_id = c.id AND s.learner_id = :me AND s.status = 'accepted'))`).get({ id: id(req.params.id), me: req.userId });
    if (!c) throw new HttpError(404, 'Only people in this class can add it to a calendar');
    send(res, `skillbridge-class-${c.id}`, {
      uid: `class-${c.id}@${host}`, title: c.title, details: `${c.details ? `${c.details}\n\n` : ''}See this class: ${appUrl}/classes`,
      place: c.place || `${appUrl}/call/c${c.id}`, url: `${appUrl}/classes`, startsAt: c.starts_at, minutes: c.minutes,
    });
  });
}
