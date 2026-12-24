import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

const HOUR = 3600000;
const PASSWORD = 'test-password';
let clock = Date.UTC(2030, 0, 1);
let server, base, db, count = 0;
let outbox = [];
const mail = { delivers: true, send: async (m) => { outbox.push(m); } };

before(async () => {
  db = openDb();
  server = createApp(db, { now: () => clock, mail, appUrl: 'https://skillbridge.test/', supportEmail: 'help@skillbridge.test' }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { clock += 2 * HOUR; outbox = []; });

function client() {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(base + path, {
      method, headers: { cookie, ...(method !== 'GET' && { 'Content-Type': 'application/json' }) },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b), put: (p, b) => call('PUT', p, b) };
}

const lastTo = (email) => outbox.filter((m) => m.to === email).at(-1);
const tokenFor = (email) => lastTo(email).text.match(/#(\S+)/)[1];

async function student(name, { offers = [], verified = true, admin = false } = {}) {
  const c = client();
  c.email = `m${++count}@example.com`;
  const res = await c.post('/signup', { name, email: c.email, password: PASSWORD });
  assert.equal(res.status, 201);
  c.id = res.body.id;
  if (verified) assert.equal((await client().post('/verify', { token: tokenFor(c.email) })).status, 200);
  if (admin) db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(c.id);
  await c.put('/me', { name, offers: offers.map((s) => ({ name: s, level: 'beginner' })), wants: [] });
  c.credits = async () => (await c.get('/me')).body.credits;
  return c;
}

async function booked({ accept = true } = {}) {
  const teacher = await student('Teacher', { offers: ['Python'] });
  const learner = await student('Learner');
  const skillId = (await learner.get('/skills')).body.skills.find((s) => s.name === 'Python').id;
  const { body } = await learner.post('/sessions', { teacherId: teacher.id, skillId, startsAt: clock + 24 * HOUR, minutes: 60 });
  if (accept) assert.equal((await teacher.post(`/sessions/${body.id}/accept`)).status, 200);
  return { teacher, learner, sid: body.id };
}
const statusOf = async (c, sid) => (await c.get('/sessions')).body.find((s) => s.id === sid).status;

test('email must be confirmed before contacting anyone', async () => {
  const other = await student('Other');
  const c = await student('New', { verified: false });
  assert.equal((await c.get('/me')).body.verified, 0);
  assert.equal((await c.post(`/messages/${other.id}`, { body: 'hi' })).status, 403);
  assert.equal((await c.post('/requests', { title: 'Help me please', skill: 'Python', minutes: 30 })).status, 403);
  assert.match(lastTo(c.email).text, /https:\/\/skillbridge\.test\/verify#/, 'no double slash in the link');
  const token = tokenFor(c.email);
  assert.equal((await client().post('/verify', { token: 'wrong' })).status, 400);
  assert.equal((await client().post('/verify', { token })).status, 200);
  assert.equal((await client().post('/verify', { token })).status, 400, 'a link works once');
  assert.equal((await c.post(`/messages/${other.id}`, { body: 'hi' })).status, 201);
});

test('confirmation links: resending replaces the old one, is limited, and expires', async () => {
  const c = await student('C', { verified: false });
  const first = tokenFor(c.email);
  assert.equal((await c.post('/me/verification')).status, 200);
  assert.equal((await client().post('/verify', { token: first })).status, 400);
  for (let i = 0; i < 4; i++) await c.post('/me/verification');
  assert.equal((await c.post('/me/verification')).status, 429);
  clock += 73 * HOUR;
  assert.equal((await client().post('/verify', { token: tokenFor(c.email) })).status, 400);
});

test('forgot password: same answer for everyone, one use, 1 hour, signs out other devices', async () => {
  const c = await student('C');
  outbox = [];
  assert.deepEqual((await client().post('/forgot-password', { email: 'nobody@example.com' })).body, {});
  assert.equal(outbox.length, 0);
  assert.deepEqual((await client().post('/forgot-password', { email: c.email.toUpperCase() })).body, {});
  const token = tokenFor(c.email);
  const fresh = client();
  assert.equal((await fresh.post('/reset-password', { token, password: 'short' })).status, 400);
  assert.equal((await fresh.post('/verify', { token })).status, 400, 'a reset link is not a confirmation link');
  assert.equal((await fresh.post('/reset-password', { token, password: 'brand-new-password' })).status, 200);
  assert.equal((await fresh.get('/me')).status, 200);
  assert.equal((await c.get('/me')).status, 401);
  assert.equal((await client().post('/login', { email: c.email, password: PASSWORD })).status, 401);
  assert.equal((await client().post('/reset-password', { token, password: 'another-password' })).status, 400);
  await client().post('/forgot-password', { email: c.email });
  clock += HOUR + 1;
  assert.equal((await client().post('/reset-password', { token: tokenFor(c.email), password: 'another-password' })).status, 400);
});

test('changing email needs the password and a new confirmation', async () => {
  const c = await student('C');
  const taken = await student('Taken');
  assert.equal((await c.put('/me/email', { email: 'new@example.com', password: 'nope' })).status, 400);
  assert.equal((await c.put('/me/email', { email: taken.email, password: PASSWORD })).status, 409);
  const res = await c.put('/me/email', { email: 'new@example.com', password: PASSWORD });
  assert.equal(res.body.verified, 0);
  await client().post('/verify', { token: tokenFor('new@example.com') });
  assert.equal((await c.get('/me')).body.verified, 1);
});

test('session updates are emailed unless turned off', async () => {
  const { teacher, learner, sid } = await booked();
  assert.match(lastTo(teacher.email).subject, /asked you to teach them Python/);
  assert.match(lastTo(learner.email).subject, /accepted your session/);
  await learner.put('/me/preferences', { emailUpdates: false });
  outbox = [];
  await teacher.post(`/sessions/${sid}/cancel`);
  assert.equal(lastTo(learner.email), undefined);
});

test('names are escaped in HTML emails', async () => {
  const c = await student('<img src=x>');
  assert.ok(!lastTo(c.email).html.includes('<img'));
});

test('blocking hides both people, stops contact and withdraws open proposals', async () => {
  const { teacher, learner, sid } = await booked({ accept: false });
  assert.equal((await teacher.post(`/users/${learner.id}/block`)).status, 200);
  assert.equal(await statusOf(learner, sid), 'cancelled');
  assert.equal((await learner.get(`/users/${teacher.id}`)).status, 404);
  assert.equal((await teacher.get(`/users/${learner.id}`)).body.blocked, 1);
  const seen = async (c, id) => (await c.get('/users?q=Python')).body.users.some((u) => u.id === id);
  assert.equal(await seen(learner, teacher.id), false);
  for (const [from, to] of [[learner, teacher], [teacher, learner]]) {
    assert.equal((await from.post(`/messages/${to.id}`, { body: 'hi' })).status, 403);
    assert.equal((await from.get(`/messages/${to.id}`)).body.canSend, false);
  }
  await learner.post('/requests', { title: 'Help me please', skill: 'Python', minutes: 30 });
  const visible = (await teacher.get('/requests')).body.some((r) => r.userId === learner.id);
  assert.equal(visible, false);
  assert.equal((await teacher.get('/blocks')).body.length, 1);
  await teacher.post(`/users/${learner.id}/unblock`);
  assert.equal((await learner.post(`/messages/${teacher.id}`, { body: 'hi' })).status, 201);
});

test('reports reach admins only, and are resolved once', async () => {
  const admin = await student('Admin', { admin: true });
  const a = await student('A'), b = await student('B');
  const report = { reason: 'Spam or scam', details: 'Keeps sending me adverts.' };
  assert.equal((await a.post(`/users/${a.id}/report`, report)).status, 400);
  assert.equal((await a.post(`/users/${b.id}/report`, { ...report, reason: 'x' })).status, 400);
  assert.equal((await a.post(`/users/${b.id}/report`, report)).status, 201);
  assert.equal((await a.post(`/users/${b.id}/report`, report)).status, 409);
  for (const path of ['/admin/reports', '/admin/users', '/admin/overview', '/admin/disputes']) assert.equal((await b.get(path)).status, 404);
  assert.equal((await b.post(`/admin/users/${a.id}/suspend`)).status, 404);
  assert.equal((await b.get('/me')).body.adminTasks, null);
  assert.equal((await admin.get('/me')).body.adminTasks, 1);
  const [r] = (await admin.get('/admin/reports')).body;
  assert.equal(r.subjectId, b.id);
  assert.equal((await admin.post(`/admin/reports/${r.id}/resolve`, { outcome: 'Warned them' })).status, 200);
  assert.equal((await admin.post(`/admin/reports/${r.id}/resolve`, { outcome: 'Again' })).status, 404);
  assert.equal((await admin.get('/admin/reports?resolved=1')).body[0].outcome, 'Warned them');
});

test('suspending signs out, hides, refunds bookings and blocks sign-in until restored', async () => {
  const admin = await student('Admin', { admin: true });
  const { teacher, learner, sid } = await booked();
  assert.equal(await learner.credits(), 2);
  assert.equal((await admin.post(`/admin/users/${teacher.id}/suspend`)).status, 200);
  assert.equal((await teacher.get('/me')).status, 401);
  assert.equal((await client().post('/login', { email: teacher.email, password: PASSWORD })).status, 403);
  assert.equal(await statusOf(learner, sid), 'cancelled');
  assert.equal(await learner.credits(), 4);
  assert.equal((await learner.get(`/users/${teacher.id}`)).status, 404);
  assert.equal((await admin.post(`/admin/users/${admin.id}/suspend`)).status, 409, 'admins are protected');
  await admin.post(`/admin/users/${teacher.id}/restore`);
  assert.equal((await teacher.post('/login', { email: teacher.email, password: PASSWORD })).status, 200);
});

test('an admin settles a reported session either way, once', async () => {
  const admin = await student('Admin', { admin: true });
  for (const [outcome, learnerHas, teacherHas] of [['refund', 4, 4], ['pay', 2, 6]]) {
    const { teacher, learner, sid } = await booked();
    assert.equal((await admin.post(`/admin/disputes/${sid}/${outcome}`)).status, 409, 'nothing reported yet');
    clock += 25 * HOUR;
    assert.equal((await learner.post(`/sessions/${sid}/dispute`)).status, 200);
    assert.ok((await admin.get('/admin/disputes')).body.some((d) => d.id === sid));
    assert.equal((await admin.post(`/admin/disputes/${sid}/${outcome}`)).status, 200);
    assert.equal((await admin.post(`/admin/disputes/${sid}/${outcome}`)).status, 409);
    assert.deepEqual([await learner.credits(), await teacher.credits()], [learnerHas, teacherHas]);
  }
});

test('deleting an account removes personal details and settles its sessions', async () => {
  const { teacher, learner, sid } = await booked();
  await learner.post(`/messages/${teacher.id}`, { body: 'See you there' });
  assert.equal((await teacher.post('/me/delete', { password: 'nope' })).status, 400);
  assert.equal((await teacher.post('/me/delete', { password: PASSWORD })).status, 200);
  assert.equal(await learner.credits(), 4, 'a future session is refunded');
  assert.equal((await learner.get('/sessions')).body.find((s) => s.id === sid).otherName, 'Deleted account');
  assert.equal((await learner.get(`/messages/${teacher.id}`)).body.canSend, false);
  assert.equal((await client().post('/login', { email: teacher.email, password: PASSWORD })).status, 401);
  const row = JSON.stringify(db.prepare('SELECT * FROM users WHERE id = ?').get(teacher.id));
  assert.ok(!row.includes(teacher.email) && !row.includes('Teacher'));
  assert.equal((await client().post('/signup', { name: 'Back', email: teacher.email, password: PASSWORD })).status, 201);
});

test('a learner who leaves after the session still pays the teacher', async () => {
  const { teacher, learner } = await booked();
  clock += 25 * HOUR;
  await learner.post('/me/delete', { password: PASSWORD });
  assert.equal(await teacher.credits(), 6);
});

test('data download has the account data and no password', async () => {
  const c = await student('Mine');
  const { body } = await c.get('/me/export');
  assert.equal(body.profile.name, 'Mine');
  assert.equal(body.credits.length, 1);
  assert.ok(!JSON.stringify(body).includes('password'));
});

test('writes are limited per person per minute', async () => {
  const c = await student('Fast');
  clock += 61000;
  const all = [];
  for (let i = 0; i < 61; i++) all.push((await c.put('/me/preferences', { emailUpdates: true })).status);
  assert.equal(all[59], 200);
  assert.equal(all[60], 429);
});

test('security headers are set', async () => {
  const { headers } = await client().get('/health');
  assert.match(headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-powered-by'), null);
});

test('a database from before this version is upgraded once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skillbridge-'));
  const file = join(dir, 'old.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL, name TEXT NOT NULL,
    college TEXT NOT NULL DEFAULT '', bio TEXT NOT NULL DEFAULT '', availability TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
    INSERT INTO users (email, password, name, created_at) VALUES ('old@example.com', 'x', 'Old', 5)`);
  old.close();
  openDb(file).close();
  const again = openDb(file);
  assert.equal(again.prepare('SELECT verified_at FROM users').get().verified_at, 5);
  again.close();
  rmSync(dir, { recursive: true });
});
