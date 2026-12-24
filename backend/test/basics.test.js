import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { calendarFile } from '../src/calendar.js';
import { openDb } from '../src/db.js';

const MINUTE = 60000, HOUR = 60 * MINUTE;
let clock = Date.UTC(2030, 0, 1);
let server, base, db, app, count = 0, outbox = [];

before(async () => {
  db = openDb();
  app = createApp(db, { now: () => clock, appUrl: 'https://skillbridge.test', mail: { delivers: true, send: async (m) => { outbox.push(m); } } });
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { app.locals.closeStreams(); server.closeAllConnections(); server.close(); });
beforeEach(() => { clock += 72 * HOUR; outbox = []; });

function client() {
  let cookie = '';
  const raw = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json' }) }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return res;
  };
  const call = async (...a) => { const res = await raw(...a); return { status: res.status, body: await res.json() }; };
  return { raw, get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), put: (p, b) => call('PUT', p, b) };
}
async function student(name, offers = []) {
  const c = client();
  c.email = `r${++count}@example.com`;
  const res = await c.post('/signup', { name, email: c.email, password: 'test-password' });
  assert.equal(res.status, 201);
  c.id = res.body.id;
  db.prepare('UPDATE users SET verified_at = ? WHERE id = ?').run(clock, c.id);
  await c.put('/me', { name, offers: offers.map((n) => ({ name: n, level: 'beginner' })), wants: [] });
  c.reminders = async () => (await c.get('/notifications')).body.map((n) => n.body).filter((b) => /starts in/.test(b)).reverse();
  return c;
}
const skillId = (name) => db.prepare('SELECT id FROM skills WHERE name = ?').get(name).id;
async function book(learner, teacher, startsIn, extra = {}) {
  const { body, status } = await learner.post('/sessions', { teacherId: teacher.id, skillId: skillId('Guitar'), startsAt: clock + startsIn, minutes: 60, ...extra });
  assert.equal(status, 201);
  assert.equal((await teacher.post(`/sessions/${body.id}/accept`)).status, 200);
  return body.id;
}
/** Moves time on in the same steps as the server's timer. */
const pass = (ms) => { for (let t = 0; t < ms; t += 5 * MINUTE) { clock += 5 * MINUTE; app.locals.settle(); } };

test('both people are reminded a day and an hour before, once each', async () => {
  const [teacher, learner] = [await student('Tara', ['Guitar']), await student('Leo')];
  await book(learner, teacher, 48 * HOUR);
  pass(23 * HOUR);
  assert.deepEqual(await learner.reminders(), []);
  outbox = [];
  pass(24 * HOUR + 30 * MINUTE);
  assert.deepEqual(await learner.reminders(), ['Your Guitar session with Tara starts in 24 hours', 'Your Guitar session with Tara starts in about an hour']);
  assert.deepEqual(await teacher.reminders(), ['Your Guitar session with Leo starts in 24 hours', 'Your Guitar session with Leo starts in about an hour']);
  assert.equal(outbox.filter((m) => m.to === learner.email).length, 2, 'and by email');
});

test('no reminder for short notice, cancelled sessions, or people who turned them off', async () => {
  const teacher = await student('T', ['Guitar']);
  const [soon, cancelled, quiet, late] = [await student('A'), await student('B'), await student('C'), await student('D')];
  await book(soon, teacher, 5 * HOUR);
  const gone = await book(cancelled, teacher, 30 * HOUR);
  await cancelled.post(`/sessions/${gone}/cancel`);
  assert.equal((await quiet.put('/me/preferences', { reminders: false })).body.reminders, 0);
  await book(quiet, teacher, 33 * HOUR);
  pass(HOUR);
  assert.deepEqual(await soon.reminders(), [], 'booked for today');
  pass(3 * HOUR + 5 * MINUTE);
  assert.equal((await soon.reminders()).length, 1, 'only the hour before');
  // A server that was off sends one late reminder, not two.
  const id = await book(late, teacher, 40 * HOUR);
  clock += 40 * HOUR - 20 * MINUTE;
  app.locals.settle(); app.locals.settle();
  assert.deepEqual(await late.reminders(), ['Your Guitar session with T starts in 20 minutes']);
  assert.ok(id);
  assert.deepEqual(await cancelled.reminders(), []);
  assert.deepEqual(await quiet.reminders(), []);
});

test('moving a session starts its reminders again', async () => {
  const [teacher, learner] = [await student('T', ['Guitar']), await student('L')];
  const id = await book(learner, teacher, 25 * HOUR);
  pass(2 * HOUR);
  assert.equal((await learner.reminders()).length, 1);
  await learner.post(`/sessions/${id}/reschedule`, { startsAt: clock + 50 * HOUR, place: '' });
  await teacher.post(`/sessions/${id}/accept`);
  pass(27 * HOUR);
  assert.equal((await learner.reminders()).length, 2);
});

test('a class reminds each learner, and its teacher once', async () => {
  const [teacher, a, b] = [await student('T', ['Guitar']), await student('A'), await student('B')];
  const { body } = await teacher.post('/classes', { skillId: skillId('Guitar'), title: 'First chords', startsAt: clock + 30 * HOUR, minutes: 60, seats: 3 });
  for (const s of [a, b]) assert.equal((await s.post(`/classes/${body.id}/join`)).status, 201);
  pass(7 * HOUR);
  assert.deepEqual(await teacher.reminders(), ['Your class “First chords” starts in 24 hours, with 2 learners']);
  assert.deepEqual(await a.reminders(), ['Your class “First chords” starts in 24 hours']);
});

test('calendar files: right time, safe text, and only for people in the session', async () => {
  const [teacher, learner, other] = [await student('Tara, B.Sc; x', ['Guitar']), await student('Leo'), await student('O')];
  const startsAt = clock + 48 * HOUR;
  const id = await book(learner, teacher, 48 * HOUR, { note: `Chords\nEND:VEVENT ${'é'.repeat(80)}` });
  const res = await learner.raw('GET', `/sessions/${id}/calendar`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/calendar/);
  assert.match(res.headers.get('content-disposition'), /skillbridge-session-\d+\.ics/);
  const file = await res.text();
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.000/g, '');
  assert.ok(file.includes(`DTSTART:${utc(startsAt)}\r\nDTEND:${utc(startsAt + HOUR)}\r\n`));
  assert.ok(file.includes('SUMMARY:Learning Guitar with Tara\\, B.Sc\\; x'));
  assert.equal(file.match(/^END:VEVENT\r$/gm).length, 1, 'a note cannot add lines');
  assert.ok(file.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'long lines are folded');
  assert.ok(file.replaceAll('\r\n ', '').includes('é'.repeat(80)));
  assert.ok(file.replaceAll('\r\n ', '').includes(`LOCATION:https://skillbridge.test/call/s${id}`));
  assert.equal((await other.raw('GET', `/sessions/${id}/calendar`)).status, 404);
  assert.equal((await client().raw('GET', `/sessions/${id}/calendar`)).status, 401);
  await learner.post(`/sessions/${id}/cancel`);
  assert.equal((await learner.raw('GET', `/sessions/${id}/calendar`)).status, 404);

  const made = await teacher.post('/classes', { skillId: skillId('Guitar'), title: 'Strum', startsAt, minutes: 60, seats: 3, place: 'Room 4' });
  assert.match(await (await teacher.raw('GET', `/classes/${made.body.id}/calendar`)).text(), /LOCATION:Room 4/);
  assert.equal((await learner.raw('GET', `/classes/${made.body.id}/calendar`)).status, 404, 'no seat, no place');
  assert.ok(calendarFile({ uid: 'x', title: 'a', details: '', place: '', url: 'u', startsAt: 0, minutes: 30 }, 0).endsWith('END:VCALENDAR\r\n'));
});

const jpeg = (size = 5000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(size, 7), Buffer.from([0xff, 0xd9])]);
test('photos: checked, shown to members, private otherwise, and removable', async () => {
  const [c, other, admin] = [await student('Pic'), await student('Viewer'), await student('Boss')];
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(admin.id);
  for (const bad of ['', 'nope!', Buffer.from('<svg onload=alert(1)>'.repeat(20)).toString('base64'), jpeg(210 * 1024).toString('base64'), 5]) {
    assert.equal((await c.put('/me/photo', { photo: bad })).status, 400);
  }
  const { status, body } = await c.put('/me/photo', { photo: jpeg(100 * 1024).toString('base64') });
  assert.equal(status, 200);
  const path = `/photos/${body.photo}`;
  const res = await other.raw('GET', path);
  assert.equal(res.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), jpeg(100 * 1024));
  assert.equal((await client().raw('GET', path)).status, 401, 'members only');
  assert.equal((await other.get(`/users/${c.id}`)).body.photo, body.photo);
  assert.match((await c.get('/me/export')).body.profile.photo, /^data:image\/jpeg;base64,/);

  // The passport page is public only while its owner wants it to be.
  const { passport } = (await c.put('/me/passport', { on: true })).body;
  assert.equal((await client().get(`/passport/${passport}`)).body.photo, body.photo);
  assert.equal((await client().raw('GET', `/passport/${passport}/photo/${body.photo}`)).status, 200);
  await c.put('/me/passport', { on: false });
  assert.equal((await client().raw('GET', `/passport/${passport}/photo/${body.photo}`)).status, 404);

  const next = (await c.put('/me/photo', { photo: jpeg().toString('base64') })).body.photo;
  assert.notEqual(next, body.photo);
  assert.equal((await other.raw('GET', path)).status, 404, 'the old one is gone');
  assert.equal((await other.post(`/admin/users/${c.id}/remove-photo`)).status, 404, 'admins only');
  assert.equal((await admin.post(`/admin/users/${c.id}/remove-photo`)).status, 200);
  assert.equal((await c.get('/me')).body.photo, null);
  await c.put('/me/photo', { photo: jpeg().toString('base64') });
  assert.equal((await c.post('/me/photo/remove')).body.photo, null);
  await c.put('/me/photo', { photo: jpeg().toString('base64') });
  assert.equal((await c.post('/me/delete', { password: 'test-password' })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM photos WHERE user_id = ?').get(c.id).n, 0);
});
