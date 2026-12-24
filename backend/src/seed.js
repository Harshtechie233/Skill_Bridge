// Fills an empty database with demo students so the app has something to show. Local use only.
import { hashPassword } from './auth.js';
import { DB_PATH, openDb, tx } from './db.js';
import { WELCOME_CREDITS } from './sessions.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to add demo accounts in production.');
  process.exit(1);
}

const PASSWORD = 'skillbridge-demo';
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

const PEOPLE = [
  ['Asha Demo', 'asha@example.com', 'Computer Science, 2nd year', 'I like explaining code with small, real examples.', 'Weekday evenings', { Python: 'advanced', SQL: 'intermediate' }, { 'UI/UX Design': 'beginner', Guitar: 'beginner' }],
  ['Rohan Demo', 'rohan@example.com', 'Design, 3rd year', 'Product design student. Happy to review portfolios too.', 'Weekends', { 'UI/UX Design': 'advanced', Figma: 'advanced' }, { Python: 'beginner', 'Public Speaking': 'beginner' }],
  ['Meera Demo', 'meera@example.com', 'Music, 1st year', 'Playing guitar for eight years. Beginners welcome.', 'Mornings before 10', { Guitar: 'advanced', Singing: 'intermediate' }, { English: 'intermediate', Excel: 'beginner' }],
  ['Kabir Demo', 'kabir@example.com', 'Economics, 2nd year', 'I can help you get comfortable in front of a room.', 'Tuesday and Thursday afternoons', { 'Public Speaking': 'advanced', Statistics: 'intermediate' }, { SQL: 'beginner', French: 'beginner' }],
  ['Leela Demo', 'leela@example.com', 'Mathematics, 3rd year', 'Calculus makes sense once you can picture it.', 'Any evening', { Calculus: 'advanced', French: 'intermediate' }, { Photography: 'beginner', Figma: 'beginner' }],
];

const db = openDb(DB_PATH);
if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
  console.log('The database already has accounts, so nothing was added.');
  process.exit(0);
}

const hash = await hashPassword(PASSWORD);
const skill = (name) => db.prepare('SELECT id FROM skills WHERE name = ?').get(name).id;

tx(db, () => {
  const ids = PEOPLE.map(([name, email, college, bio, availability, offers, wants]) => {
    const id = Number(db.prepare(`INSERT INTO users (email, password, name, college, bio, availability, created_at, verified_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(email, hash, name, college, bio, availability, now - 30 * DAY, now - 30 * DAY).lastInsertRowid);
    for (const [kind, list] of [['offer', offers], ['want', wants]]) {
      for (const [s, level] of Object.entries(list)) {
        db.prepare('INSERT INTO user_skills VALUES (?, ?, ?, ?)').run(id, skill(s), kind, level);
      }
    }
    db.prepare("INSERT INTO ledger (user_id, amount, kind, created_at) VALUES (?, ?, 'welcome', ?)").run(id, WELCOME_CREDITS, now - 30 * DAY);
    return id;
  });
  const [asha, rohan, meera, kabir, leela] = ids;
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(asha);

  const pastSession = (learner, teacher, skillName, daysAgo, rating, comment) => {
    const at = now - daysAgo * DAY;
    const id = Number(db.prepare(`INSERT INTO sessions (learner_id, teacher_id, skill_id, proposed_by, starts_at, minutes, credits, status, created_at)
      VALUES (?, ?, ?, ?, ?, 60, 2, 'completed', ?)`).run(learner, teacher, skill(skillName), learner, at, at - 2 * DAY).lastInsertRowid);
    const entry = db.prepare('INSERT INTO ledger (user_id, amount, kind, session_id, created_at) VALUES (?, ?, ?, ?, ?)');
    entry.run(learner, -2, 'spent', id, at - DAY);
    entry.run(teacher, 2, 'earned', id, at);
    db.prepare('INSERT INTO reviews (session_id, reviewer_id, subject_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, learner, teacher, rating, comment, at);
  };
  pastSession(rohan, asha, 'Python', 12, 5, 'Loops finally clicked. Clear and patient.');
  pastSession(asha, meera, 'Guitar', 8, 5, 'I can play three chords now!');
  pastSession(kabir, leela, 'French', 5, 4, 'Good pace and useful phrases.');

  const request = db.prepare('INSERT INTO requests (user_id, skill_id, title, details, minutes, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  request.run(rohan, skill('Python'), 'Help reading a CSV file in Python', 'I have survey results in a CSV and want to count the answers for each question.', 60, now - DAY);
  request.run(kabir, skill('SQL'), 'Understanding SQL joins', 'I mix up LEFT and INNER joins and have a quiz coming up.', 30, now - DAY / 2);
  request.run(leela, skill('Figma'), 'First steps in Figma', 'I want to design a poster for the maths club.', 60, now - DAY / 4);

  const message = db.prepare('INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?, ?, ?, ?)');
  message.run(rohan, asha, 'Hi Asha, thanks again for the Python session!', now - DAY);
  message.run(asha, rohan, 'Any time. Want to swap for some design feedback?', now - DAY + 600000);
  message.run(rohan, asha, 'Definitely. Send me what you have.', now - DAY + 1200000);
});

console.log(`Added ${PEOPLE.length} demo students. Sign in as ${PEOPLE[0][1]} (also an admin) with the password in backend/src/seed.js.`);
