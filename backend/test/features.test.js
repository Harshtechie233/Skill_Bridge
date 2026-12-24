import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
let clock = Date.UTC(2030, 0, 1);
let server, base, db, app, count = 0;
let aiCalls = [], aiFails = false;
const ai = async (kind, details) => { aiCalls.push({ kind, details }); if (aiFails) throw new Error('down'); return `A ${kind}`; };

before(async () => {
  db = openDb();
  app = createApp(db, { now: () => clock, ai, appUrl: 'https://skillbridge.test', supportEmail: 'help@skillbridge.test' });
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { app.locals.closeStreams(); server.closeAllConnections(); server.close(); });
beforeEach(() => { clock += 3 * HOUR; aiCalls = []; aiFails = false; });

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
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), put: (p, b) => call('PUT', p, b), cookie: () => cookie };
}
const list = (names) => names.map((name) => ({ name, level: 'beginner' }));
async function student(name, { offers = [], wants = [], email = `b${++count}@example.com`, admin = false } = {}) {
  const c = client();
  // Sign-ups are limited per address, which isn't what these tests are about.
  clock += 1;
  let res = await c.post('/signup', { name, email, password: 'test-password' });
  if (res.status === 429) { clock += DAY; res = await c.post('/signup', { name, email, password: 'test-password' }); }
  assert.equal(res.status, 201, JSON.stringify(res.body));
  c.id = res.body.id;
  c.email = email;
  if (admin) db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(c.id);
  assert.equal((await c.put('/me', { name, offers: list(offers), wants: list(wants) })).status, 200);
  c.credits = async () => (await c.get('/me')).body.credits;
  return c;
}
const skillId = (name) => db.prepare('SELECT id FROM skills WHERE name = ?').get(name).id;
async function book(learner, teacher, skill, { complete = false } = {}) {
  const { body, status } = await learner.post('/sessions', { teacherId: teacher.id, skillId: skillId(skill), startsAt: clock + HOUR, minutes: 60, note: 'Loops please' });
  assert.equal(status, 201, JSON.stringify(body));
  assert.equal((await teacher.post(`/sessions/${body.id}/accept`)).status, 200);
  if (complete) { clock += 3 * HOUR; assert.equal((await learner.post(`/sessions/${body.id}/complete`)).status, 200); }
  return body.id;
}

test('circles of 3 and 4 are found, joined and ended', async () => {
  const a = await student('A', { offers: ['Guitar'], wants: ['French'] });
  const b = await student('B', { offers: ['Calculus'], wants: ['Guitar'] });
  const c = await student('C', { offers: ['French'], wants: ['Calculus'] });
  const { suggestions } = (await a.get('/circles')).body;
  assert.equal(suggestions.length, 1);
  assert.deepEqual(suggestions[0].map((m) => [m.userId, m.skill]), [[a.id, 'Guitar'], [b.id, 'Calculus'], [c.id, 'French']]);
  const members = suggestions[0].map(({ userId, skillId: s }) => ({ userId, skillId: s }));
  assert.equal((await a.post('/circles', { members: [members[0], members[2], members[1]] })).status, 409, 'the order must work');
  assert.equal((await b.post('/circles', { members })).status, 400, 'only for yourself');
  const { body: { id } } = await a.post('/circles', { members });
  assert.equal((await a.post('/circles', { members })).status, 409, 'not twice');
  assert.equal((await a.get('/circles')).body.suggestions.length, 0);
  assert.equal((await b.post(`/circles/${id}/accept`)).status, 200);
  assert.equal((await b.get('/circles')).body.mine[0].status, 'open');
  assert.equal((await c.post(`/circles/${id}/accept`)).status, 200);
  assert.equal((await a.get('/circles')).body.mine[0].status, 'active');
  const stranger = await student('S');
  assert.equal((await stranger.post(`/circles/${id}/leave`)).status, 404);
  assert.equal((await c.post(`/circles/${id}/leave`)).status, 200);
  assert.equal((await a.get('/circles')).body.mine.length, 0);

  // Blocking anyone in it hides the circle.
  await a.post(`/users/${b.id}/block`);
  assert.equal((await c.get('/circles')).body.suggestions.length, 0);

  const w = await student('W', { offers: ['Figma'], wants: ['Excel'] });
  await student('X', { offers: ['SQL'], wants: ['Figma'] });
  await student('Y', { offers: ['Statistics'], wants: ['SQL'] });
  await student('Z', { offers: ['Excel'], wants: ['Statistics'] });
  assert.equal((await w.get('/circles')).body.suggestions[0].length, 4);
});

test('instant help: first to accept wins, and the session is paid for', async () => {
  const learner = await student('L');
  const t1 = await student('T1', { offers: ['Photography'] });
  const t2 = await student('T2', { offers: ['Photography'] });
  const off = await student('T3', { offers: ['Photography'] });
  await off.put('/me/preferences', { instantHelp: false });
  assert.equal((await learner.post('/instant', { skill: 'Photography', topic: 'Exposure is confusing' })).status, 201);
  assert.equal((await learner.post('/instant', { skill: 'Photography', topic: 'Exposure is confusing' })).status, 409, 'one at a time');
  assert.equal((await off.get('/instant')).body.forMe.length, 0);
  const [ask] = (await t1.get('/instant')).body.forMe;
  assert.equal(ask.topic, 'Exposure is confusing');
  assert.equal((await learner.post(`/instant/${ask.id}/accept`)).status, 409, 'not your own');
  const results = await Promise.all([t1, t2].map((t) => t.post(`/instant/${ask.id}/accept`)));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await learner.credits(), 3);
  const { room } = results.find((r) => r.status === 200).body;
  assert.equal((await learner.get(`/rooms/${room}`)).status, 200, 'the call is open straight away');
  assert.equal((await learner.post('/instant', { skill: 'Photography', topic: 'Another question' })).status, 201);
  clock += 11 * 60000;
  assert.equal((await t1.get('/instant')).body.forMe.length, 0, 'ends after 10 minutes');
});

test('a failed instant match leaves no session behind', async () => {
  const learner = await student('L');
  const t = await student('T', { offers: ['Singing'] });
  await learner.post('/instant', { skill: 'Singing', topic: 'Warm-up exercises' });
  const [ask] = (await t.get('/instant')).body.forMe;
  db.prepare("INSERT INTO ledger (user_id, amount, kind, created_at) VALUES (?, -4, 'spent', ?)").run(learner.id, clock);
  assert.equal((await t.post(`/instant/${ask.id}/accept`)).status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE learner_id = ? AND status IN ('pending','accepted')").get(learner.id).n, 0);
});

test('classes: seats, credits, clashes, cancelling and pay', async () => {
  const teacher = await student('T', { offers: ['Public Speaking'] });
  const body = { skillId: skillId('Public Speaking'), title: 'Beat stage fright', startsAt: clock + DAY, minutes: 120, seats: 2, place: 'https://meet.example.com/x' };
  assert.equal((await teacher.post('/classes', { ...body, seats: 11 })).status, 400, 'at most 10 seats');
  assert.equal((await teacher.post('/classes', { ...body, seats: 10, place: '' })).status, 400, 'too big for built-in video');
  assert.equal((await teacher.post('/classes', { ...body, skillId: skillId('Guitar') })).status, 400);
  const { body: { id } } = await teacher.post('/classes', body);
  assert.equal((await teacher.post('/classes', body)).status, 409, 'clash with own class');
  const [x, y, z] = [await student('X'), await student('Y'), await student('Z')];
  assert.equal((await x.get('/classes')).body.find((c) => c.id === id).place, '', 'the link is for people with a seat');
  assert.equal((await teacher.post(`/classes/${id}/join`)).status, 400);
  for (const s of [x, y]) assert.equal((await s.post(`/classes/${id}/join`)).status, 201);
  assert.equal((await x.post(`/classes/${id}/join`)).status, 409);
  assert.equal((await z.post(`/classes/${id}/join`)).status, 409, 'full');
  assert.equal(await x.credits(), 2, '2 hours cost 2 credits, half of one-to-one');
  const seat = (await x.get('/classes')).body.find((c) => c.id === id).mySession;
  assert.equal((await x.post(`/sessions/${seat}/reschedule`, { startsAt: clock + 2 * DAY })).status, 409);
  assert.equal((await x.post(`/sessions/${seat}/cancel`)).status, 200);
  assert.equal(await x.credits(), 4);
  assert.equal((await z.post(`/classes/${id}/join`)).status, 201, 'the seat is free again');
  clock += DAY + 3 * HOUR;
  assert.equal((await teacher.post(`/classes/${id}/cancel`)).status, 409, 'already started');
  for (const s of [y, z]) {
    const mine = (await s.get('/sessions')).body.find((r) => r.classId === id);
    assert.equal((await s.post(`/sessions/${mine.id}/complete`)).status, 200);
  }
  assert.equal(await teacher.credits(), 8);

  const { body: second } = await teacher.post('/classes', { ...body, startsAt: clock + DAY });
  await x.post(`/classes/${second.id}/join`);
  assert.equal((await x.post(`/classes/${second.id}/cancel`)).status, 404);
  assert.equal((await teacher.post(`/classes/${second.id}/cancel`)).status, 200);
  assert.equal(await x.credits(), 4);
});

test('deleting an account refunds the class it was teaching', async () => {
  const t = await student('T', { offers: ['Drawing'] });
  const x = await student('X');
  const made = await t.post('/classes', { skillId: skillId('Drawing'), title: 'Drawing hands', startsAt: clock + DAY, minutes: 60, seats: 3 });
  await x.post(`/classes/${made.body.id}/join`);
  assert.equal(await x.credits(), 3);
  assert.equal((await t.post('/me/delete', { password: 'test-password' })).status, 200);
  assert.equal(await x.credits(), 4);
  assert.ok(!(await x.get('/classes')).body.some((c) => c.id === made.body.id));
});

test('scarce skills show on the board and pay a bonus once', async () => {
  const teacher = await student('T', { offers: ['Pottery'] });
  const learners = [];
  for (let i = 0; i < 3; i++) learners.push(await student(`W${i}`, { wants: ['Pottery'] }));
  const row = (await learners[0].get('/demand')).body.find((d) => d.name === 'Pottery');
  assert.deepEqual([row.wanted, row.taught, row.bonus], [3, 1, true]);
  await book(learners[0], teacher, 'Pottery', { complete: true });
  assert.equal(await teacher.credits(), 7, '4 welcome, 2 earned, 1 bonus');
  await book(learners[1], teacher, 'Pottery', { complete: true });
  assert.equal(await teacher.credits(), 9);
});

test('the passport is private until switched on, and hides private things', async () => {
  const teacher = await student('Ünal Teacher', { offers: ['Chess'] });
  const learner = await student('Secret Learner');
  const sid = await book(learner, teacher, 'Chess', { complete: true });
  await learner.post(`/sessions/${sid}/review`, { rating: 5, comment: 'Great openings' });
  assert.equal((await teacher.get('/me')).body.passport, null);
  const { body: { passport } } = await teacher.put('/me/passport', { on: true });
  const { body, status } = await client().get(`/passport/${passport}`);
  assert.equal(status, 200);
  assert.deepEqual(body.skills, [{ name: 'Chess', sessions: 1, learners: 1, minutes: 60 }]);
  assert.equal(body.reviews[0].comment, 'Great openings');
  assert.ok(!JSON.stringify(body).includes('Secret') && !JSON.stringify(body).includes('@'));
  await teacher.put('/me/passport', { on: false });
  assert.equal((await client().get(`/passport/${passport}`)).status, 404);
});

test('calls are only for the people in the session, near its time', async () => {
  const teacher = await student('T', { offers: ['German'] });
  const [learner, other] = [await student('L'), await student('O')];
  const sid = await book(learner, teacher, 'German');
  assert.equal((await learner.get(`/rooms/s${sid}`)).status, 409, 'too early');
  clock += 50 * 60000;
  const { body } = await learner.get(`/rooms/s${sid}`);
  assert.equal(body.people.length, 2);
  assert.equal((await other.get(`/rooms/s${sid}`)).status, 404);
  assert.equal((await other.post(`/rooms/s${sid}/signal`, { data: { type: 'hello' } })).status, 404);

  const abort = new AbortController();
  const events = await fetch(`${base}/events`, { headers: { cookie: teacher.cookie() }, signal: abort.signal });
  const reader = events.body.getReader();
  await reader.read();
  assert.equal((await learner.post(`/rooms/s${sid}/signal`, { data: { type: 'hello' } })).status, 200);
  const got = new TextDecoder().decode((await reader.read()).value);
  abort.abort();
  assert.deepEqual(JSON.parse(got.match(/data: (.*)/)[1]), { type: 'signal', room: `s${sid}`, from: learner.id, data: { type: 'hello' } });
  clock += 4 * HOUR;
  assert.equal((await learner.get(`/rooms/s${sid}`)).status, 409, 'over');
});

test('AI helper: limits, no personal details, and failures are not counted', async () => {
  const teacher = await student('Teacherperson', { offers: ['Spanish'] });
  const learner = await student('Learnerperson');
  const sid = await book(learner, teacher, 'Spanish');
  assert.equal((await (await student('O')).post(`/sessions/${sid}/ai/plan`)).status, 404);
  aiFails = true;
  assert.equal((await learner.post(`/sessions/${sid}/ai/plan`)).status, 500);
  aiFails = false;
  assert.equal((await learner.post(`/sessions/${sid}/ai/recap`, { input: 'short' })).status, 400);
  const plan = await learner.post(`/sessions/${sid}/ai/plan`, { input: 'Order food' });
  assert.deepEqual(plan.body, { body: 'A plan', left: 9 });
  assert.ok(!/person|@/i.test(JSON.stringify(aiCalls)));
  assert.equal((await teacher.get(`/sessions/${sid}/notes`)).body.notes[0].body, 'A plan', 'both people see it');
  const burst = await Promise.all(Array.from({ length: 12 }, () => learner.post(`/sessions/${sid}/ai/plan`)));
  assert.equal(burst.filter((r) => r.status === 200).length, 9);
  clock += 31 * DAY;
  await learner.post('/login', { email: learner.email, password: 'test-password' });
  assert.equal((await learner.get(`/sessions/${sid}/notes`)).body.left, 10);
});

test('colleges: a confirmed address gives the badge and the campus filter', async () => {
  const admin = await student('Admin', { admin: true });
  const early = await student('Early', { email: 'early@cs.iitx.ac.in' });
  assert.equal((await early.post('/admin/colleges', { name: 'IIT X', domain: 'iitx.ac.in' })).status, 404, 'admins only');
  assert.equal((await admin.post('/admin/colleges', { name: 'G', domain: 'gmail.com' })).status, 400);
  assert.equal((await admin.post('/admin/colleges', { name: 'IIT X', domain: '@IITX.ac.in' })).status, 201);
  assert.equal((await admin.post('/admin/colleges', { name: 'Again', domain: 'iitx.ac.in' })).status, 409);
  assert.equal((await early.get('/me')).body.verifiedCollege, 'IIT X', 'existing members are matched');
  const late = await student('Late', { email: 'late@iitx.ac.in', offers: ['Piano'] });
  const fake = await student('Fake', { email: 'x@notiitx.ac.in' });
  assert.equal((await fake.get('/me')).body.verifiedCollege, null);
  assert.deepEqual((await early.get('/users?campus=1')).body.users.map((u) => u.id), [late.id]);
  assert.equal((await admin.get('/admin/community')).body.colleges.find((c) => c.name === 'IIT X').members, 2);
});

test('questions from the contact page reach the admin and are limited', async () => {
  const admin = await student('Admin', { admin: true });
  const question = { name: 'Sam', email: 'sam@example.com', message: 'How do I join?' };
  assert.equal((await client().post('/contact', { ...question, email: 'nope!' })).status, 400);
  assert.equal((await client().post('/contact', { ...question, message: '' })).status, 400);
  for (let i = 0; i < 5; i++) assert.equal((await client().post('/contact', question)).status, 201);
  assert.equal((await client().post('/contact', question)).status, 429);
  const { questions } = (await admin.get('/admin/community')).body;
  assert.equal(questions.length, 5);
  assert.equal((await admin.get('/me')).body.adminTasks, 5);
  assert.equal((await admin.post(`/admin/questions/${questions[0].id}/done`)).status, 200);
  assert.equal((await admin.get('/admin/community')).body.questions.length, 4);
});
