import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

const HOUR = 3600000;
let clock = Date.UTC(2030, 0, 1);
let server, base, db, count = 0;

before(async () => {
  db = openDb();
  server = createApp(db, { now: () => clock }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.closeAllConnections(); server.close(); });

function client() {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method, headers: { cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json' }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  return {
    get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), put: (p, b) => call('PUT', p, b),
    get cookie() { return cookie; },
  };
}

async function student(name, offers = [], wants = []) {
  const c = client();
  const email = `s${++count}@example.com`;
  // Sign-ups are limited per IP per hour, so move time along between them.
  if (count % 15 === 0) clock += 2 * HOUR;
  const res = await c.post('/signup', { name, email, password: 'test-password' });
  assert.equal(res.status, 201);
  c.id = res.body.id;
  c.email = email;
  const list = (l) => l.map((s) => ({ name: s, level: 'beginner' }));
  assert.equal((await c.put('/me', { name, offers: list(offers), wants: list(wants) })).status, 200);
  c.credits = async () => (await c.get('/me')).body.credits;
  c.skillId = async (s) => (await c.get('/skills')).body.skills.find((x) => x.name === s).id;
  c.session = async (sid) => (await c.get('/sessions')).body.find((x) => x.id === sid);
  return c;
}

async function booking({ minutes = 60, inHours = 24 } = {}) {
  const teacher = await student('Teacher', ['Python']);
  const learner = await student('Learner', [], ['Python']);
  const res = await learner.post('/sessions', {
    teacherId: teacher.id, skillId: await learner.skillId('Python'), startsAt: clock + inHours * HOUR, minutes,
  });
  return { teacher, learner, res, sid: res.body.id };
}

test('accounts: sign up, sign in, sign out, wrong password, duplicates', async () => {
  const a = await student('A');
  assert.equal(await a.credits(), 4);
  assert.equal((await client().post('/signup', { name: 'B', email: a.email.toUpperCase(), password: 'test-password' })).status, 409);
  const b = client();
  assert.equal((await b.post('/login', { email: a.email, password: 'nope' })).status, 401);
  assert.equal((await b.get('/me')).status, 401);
  assert.equal((await b.post('/login', { email: a.email, password: 'test-password' })).status, 200);
  const stolen = b.cookie;
  await b.post('/logout');
  const res = await fetch(`${base}/me`, { headers: { cookie: stolen } });
  assert.equal(res.status, 401, 'a signed-out cookie stops working');
});

test('login locks after repeated failures', async () => {
  const a = await student('A');
  const c = client();
  for (let i = 0; i < 10; i++) await c.post('/login', { email: a.email, password: 'nope' });
  assert.equal((await c.post('/login', { email: a.email, password: 'test-password' })).status, 429);
  clock += HOUR;
  assert.equal((await c.post('/login', { email: a.email, password: 'test-password' })).status, 200);
});

test('changing the password signs out other devices', async () => {
  const a = await student('A');
  const other = client();
  await other.post('/login', { email: a.email, password: 'test-password' });
  assert.equal((await a.put('/me/password', { current: 'wrong', next: 'another-password' })).status, 400);
  assert.equal((await a.put('/me/password', { current: 'test-password', next: 'another-password' })).status, 200);
  assert.equal((await a.get('/me')).status, 200);
  assert.equal((await other.get('/me')).status, 401);
});

test('non-JSON writes are rejected (cross-site form posts)', async () => {
  const a = await student('A');
  const res = await fetch(`${base}/logout`, { method: 'POST', headers: { cookie: a.cookie, 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(res.status, 415);
});

test('matching ranks two-way swaps first and never leaks emails', async () => {
  const me = await student('Me', ['Knitting'], ['Pottery']);
  const oneWay = await student('One', ['Pottery']);
  const twoWay = await student('Two', ['Pottery'], ['Knitting']);
  const { body } = await me.get('/users?matches=1');
  assert.deepEqual(body.users.map((u) => u.id), [twoWay.id, oneWay.id]);
  assert.equal(JSON.stringify(body).includes('@example.com'), false);
  assert.equal(JSON.stringify((await me.get(`/users/${twoWay.id}`)).body).includes('@example.com'), false);
  assert.equal((await me.get('/users?q=potter')).body.users.length, 2);
  assert.equal((await me.get('/users?q=%25')).body.users.length, 0, '% is not a wildcard');
});

test('a skill cannot be in both lists, and a rejected save changes nothing', async () => {
  const a = await student('A', ['Python']);
  const same = [{ name: 'Guitar', level: 'beginner' }];
  assert.equal((await a.put('/me', { name: 'A', offers: same, wants: same })).status, 400);
  assert.deepEqual((await a.get('/me')).body.offers.map((s) => s.name), ['Python']);
});

test('session: book, accept, complete, review; credits move once', async () => {
  const { teacher, learner, sid } = await booking();
  assert.equal((await learner.post(`/sessions/${sid}/accept`)).status, 403);
  assert.equal(await learner.credits(), 4);
  assert.equal((await teacher.post(`/sessions/${sid}/accept`)).status, 200);
  assert.equal((await teacher.post(`/sessions/${sid}/accept`)).status, 409);
  assert.equal(await learner.credits(), 2);
  assert.equal(await teacher.credits(), 4);
  assert.equal((await learner.post(`/sessions/${sid}/complete`)).status, 409, 'not started yet');
  assert.equal((await learner.post(`/sessions/${sid}/review`, { rating: 5 })).status, 409);
  clock += 25 * HOUR;
  assert.equal((await teacher.post(`/sessions/${sid}/complete`)).status, 403);
  assert.equal((await learner.post(`/sessions/${sid}/complete`)).status, 200);
  assert.equal((await learner.post(`/sessions/${sid}/complete`)).status, 409);
  assert.equal(await teacher.credits(), 6);
  assert.equal(await learner.credits(), 2);
  assert.equal((await learner.post(`/sessions/${sid}/review`, { rating: 4, comment: 'Good' })).status, 201);
  assert.equal((await learner.post(`/sessions/${sid}/review`, { rating: 1 })).status, 409);
  const profile = (await learner.get(`/users/${teacher.id}`)).body;
  assert.equal(profile.rating, 4);
  assert.equal(profile.taught, 1);
});

test('cancelling and rescheduling give the credits back', async () => {
  const { teacher, learner, sid } = await booking();
  await teacher.post(`/sessions/${sid}/accept`);
  assert.equal((await teacher.post(`/sessions/${sid}/reschedule`, { startsAt: clock + 48 * HOUR })).status, 200);
  assert.equal(await learner.credits(), 4);
  assert.equal((await learner.post(`/sessions/${sid}/accept`)).status, 200);
  assert.equal(await learner.credits(), 2);
  assert.equal((await learner.post(`/sessions/${sid}/cancel`)).status, 200);
  assert.equal(await learner.credits(), 4);
  assert.equal((await learner.post(`/sessions/${sid}/cancel`)).status, 409);
  assert.equal(await learner.credits(), 4);
});

test('a learner cannot take a refund after the session starts; a dispute holds the credits', async () => {
  const { teacher, learner, sid } = await booking();
  await teacher.post(`/sessions/${sid}/accept`);
  clock += 25 * HOUR;
  assert.equal((await learner.post(`/sessions/${sid}/cancel`)).status, 409);
  assert.equal((await learner.post(`/sessions/${sid}/dispute`)).status, 200);
  clock += 200 * HOUR;
  assert.equal((await teacher.session(sid)).status, 'disputed');
  assert.equal(await teacher.credits(), 4);
  assert.equal((await teacher.post(`/sessions/${sid}/cancel`)).status, 200);
  assert.equal(await learner.credits(), 4);
});

test('unconfirmed sessions pay out after 72 hours; unanswered ones expire', async () => {
  const a = await booking();
  await a.teacher.post(`/sessions/${a.sid}/accept`);
  const b = await booking();
  clock += (25 + 71) * HOUR;
  assert.equal((await a.teacher.session(a.sid)).status, 'accepted');
  assert.equal((await b.learner.session(b.sid)).status, 'expired');
  clock += HOUR;
  assert.equal((await a.teacher.session(a.sid)).status, 'completed');
  assert.equal(await a.teacher.credits(), 6);
  assert.equal(await b.learner.credits(), 4);
});

test('credits cannot be overspent, and times cannot clash', async () => {
  const { teacher, learner, sid } = await booking({ minutes: 120 });
  const skillId = await learner.skillId('Python');
  const again = await learner.post('/sessions', { teacherId: teacher.id, skillId, startsAt: clock + 72 * HOUR, minutes: 60 });
  await teacher.post(`/sessions/${sid}/accept`);
  assert.equal(await learner.credits(), 0);
  assert.equal((await teacher.post(`/sessions/${again.body.id}/accept`)).status, 409);
  assert.equal(await learner.credits(), 0);
  const other = await student('Other');
  const clash = await other.post('/sessions', { teacherId: teacher.id, skillId, startsAt: clock + 25 * HOUR, minutes: 60 });
  assert.equal(clash.status, 409);
  const adjacent = await other.post('/sessions', { teacherId: teacher.id, skillId, startsAt: clock + 26 * HOUR, minutes: 60 });
  assert.equal(adjacent.status, 201);
});

test('bookings are validated', async () => {
  const { teacher, learner } = await booking();
  const skillId = await learner.skillId('Python');
  const good = { teacherId: teacher.id, skillId, startsAt: clock + HOUR, minutes: 60 };
  for (const bad of [{ startsAt: clock - 1 }, { startsAt: 'soon' }, { minutes: 45 }, { minutes: -60 }, { teacherId: learner.id }, { skillId: await learner.skillId('Guitar') }]) {
    assert.ok((await learner.post('/sessions', { ...good, ...bad })).status >= 400, JSON.stringify(bad));
  }
});

test("strangers cannot see or act on someone else's session", async () => {
  const { sid } = await booking();
  const stranger = await student('Stranger');
  for (const action of ['accept', 'cancel', 'complete', 'dispute', 'review', 'constructor']) {
    assert.equal((await stranger.post(`/sessions/${sid}/${action}`, { rating: 1 })).status, 404, action);
  }
  assert.equal((await stranger.get('/sessions')).body.length, 0);
});

test('help requests: offers, one winner, reopening on cancel, closing', async () => {
  const asker = await student('Asker');
  const [h1, h2] = [await student('H1', ['Physics']), await student('H2')];
  const { body: { id: rid } } = await asker.post('/requests', { title: 'Help with optics', skill: 'physics', minutes: 60 });
  const offer = (h, hours) => h.post(`/requests/${rid}/offer`, { startsAt: clock + hours * HOUR });
  assert.equal((await offer(asker, 5)).status, 400);
  const o1 = await offer(h1, 5);
  assert.equal((await offer(h1, 6)).status, 409);
  const o2 = await offer(h2, 8);
  assert.equal((await asker.post(`/sessions/${o1.body.id}/accept`)).status, 200);
  assert.equal((await h2.session(o2.body.id)).status, 'declined');
  assert.equal((await offer(h2, 9)).status, 404);
  await h1.post(`/sessions/${o1.body.id}/cancel`);
  assert.equal(await asker.credits(), 4);
  const o3 = await offer(h2, 9);
  assert.equal(o3.status, 201);
  assert.equal((await h1.post(`/requests/${rid}/close`)).status, 404);
  assert.equal((await asker.post(`/requests/${rid}/close`)).status, 200);
  assert.equal((await h2.session(o3.body.id)).status, 'declined');
});

test('a rescheduled request offer can still be accepted', async () => {
  const asker = await student('Asker');
  const helper = await student('Helper');
  const { body: { id: rid } } = await asker.post('/requests', { title: 'Help with optics', skill: 'Physics', minutes: 30 });
  const { body: { id: sid } } = await helper.post(`/requests/${rid}/offer`, { startsAt: clock + 5 * HOUR });
  await asker.post(`/sessions/${sid}/accept`);
  await asker.post(`/sessions/${sid}/reschedule`, { startsAt: clock + 9 * HOUR });
  assert.equal((await helper.post(`/sessions/${sid}/accept`)).status, 200);
  assert.equal(await asker.credits(), 3);
});

test('messages: private, counted as unread, delivered live', async () => {
  const [a, b, c] = [await student('A'), await student('B'), await student('C')];
  const stop = new AbortController();
  const stream = await fetch(`${base}/events`, { headers: { cookie: b.cookie }, signal: stop.signal });
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  assert.equal((await a.post(`/messages/${b.id}`, { body: '  ' })).status, 400);
  assert.equal((await a.post(`/messages/${b.id}`, { body: 'Hello' })).status, 201);
  let seen = '';
  while (!seen.includes('"message"')) seen += (await reader.read()).value;
  stop.abort();
  assert.equal((await b.get('/me')).body.unreadMessages, 1);
  assert.equal((await b.get(`/messages/${a.id}`)).body.messages[0].body, 'Hello');
  await b.post(`/messages/${a.id}/read`);
  assert.equal((await b.get('/me')).body.unreadMessages, 0);
  assert.equal((await c.get(`/messages/${a.id}`)).body.messages.length, 0);
  assert.equal((await c.get('/conversations')).body.length, 0);
});

test('credits are never created or lost by sessions', () => {
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const total = db.prepare('SELECT SUM(amount) AS n FROM ledger').get().n;
  const held = db.prepare("SELECT COALESCE(SUM(credits),0) AS n FROM sessions WHERE status IN ('accepted','disputed')").get().n;
  assert.equal(total + held, users * 4);
});
