import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DB_PATH = process.env.DB_PATH || fileURLToPath(new URL('../data/skillbridge.db', import.meta.url));

export const CATEGORIES = [
  'Programming', 'Data & AI', 'Design', 'Languages', 'Maths & Science',
  'Business', 'Music & Arts', 'Writing', 'Crafts', 'Other',
];

const STARTER_SKILLS = {
  Programming: ['Python', 'JavaScript', 'Java', 'C++', 'React', 'SQL', 'Git', 'Data Structures'],
  'Data & AI': ['Machine Learning', 'Data Analysis', 'Excel', 'Statistics'],
  Design: ['UI/UX Design', 'Figma', 'Photoshop', 'Video Editing'],
  Languages: ['English', 'Hindi', 'French', 'German', 'Spanish', 'Japanese'],
  'Maths & Science': ['Calculus', 'Linear Algebra', 'Physics', 'Chemistry', 'Biology'],
  Business: ['Accounting', 'Marketing', 'Public Speaking', 'Interview Preparation'],
  'Music & Arts': ['Guitar', 'Piano', 'Singing', 'Drawing', 'Photography'],
  Writing: ['Essay Writing', 'Creative Writing', 'Resume Writing'],
  Crafts: ['Pottery', 'Knitting', 'Woodworking'],
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password TEXT NOT NULL,
  name TEXT NOT NULL,
  college TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS logins (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS skills (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  category TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_skills (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  kind TEXT NOT NULL CHECK (kind IN ('offer','want')),
  level TEXT NOT NULL CHECK (level IN ('beginner','intermediate','advanced')),
  PRIMARY KEY (user_id, skill_id, kind)
);
CREATE INDEX IF NOT EXISTS user_skills_by_skill ON user_skills(skill_id, kind);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','matched','closed')),
  session_id INTEGER REFERENCES sessions(id),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  learner_id INTEGER NOT NULL REFERENCES users(id),
  teacher_id INTEGER NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  request_id INTEGER REFERENCES requests(id),
  proposed_by INTEGER NOT NULL REFERENCES users(id),
  starts_at INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  credits INTEGER NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','disputed','completed','declined','cancelled','expired')),
  created_at INTEGER NOT NULL,
  CHECK (learner_id <> teacher_id)
);
CREATE INDEX IF NOT EXISTS sessions_learner ON sessions(learner_id, status);
CREATE INDEX IF NOT EXISTS sessions_teacher ON sessions(teacher_id, status);
-- Balance is always the sum of this append-only ledger, never a stored number.
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('welcome','spent','refund','earned')),
  session_id INTEGER REFERENCES sessions(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  reviewer_id INTEGER NOT NULL REFERENCES users(id),
  subject_id INTEGER NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (session_id, reviewer_id)
);
CREATE INDEX IF NOT EXISTS reviews_subject ON reviews(subject_id);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  recipient_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS messages_pair ON messages(sender_id, recipient_id, id);
CREATE INDEX IF NOT EXISTS messages_inbox ON messages(recipient_id, read_at);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  link TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, id);
`;

// Changes to databases that already exist. Each runs once; only ever add to the end.
const MIGRATIONS = [`
ALTER TABLE users ADD COLUMN verified_at INTEGER;
UPDATE users SET verified_at = created_at;
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN email_updates INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN suspended_at INTEGER;
ALTER TABLE users ADD COLUMN deleted_at INTEGER;
CREATE TABLE email_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify','reset')),
  expires_at INTEGER NOT NULL
);
CREATE TABLE blocks (
  blocker_id INTEGER NOT NULL REFERENCES users(id),
  blocked_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX blocks_blocked ON blocks(blocked_id);
CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  subject_id INTEGER NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by INTEGER REFERENCES users(id),
  outcome TEXT NOT NULL DEFAULT ''
);
CREATE INDEX reports_subject ON reports(subject_id);
`, `
CREATE TABLE colleges (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at INTEGER NOT NULL
);
ALTER TABLE users ADD COLUMN college_id INTEGER REFERENCES colleges(id);
ALTER TABLE users ADD COLUMN passport TEXT;
ALTER TABLE users ADD COLUMN instant_help INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX users_passport ON users(passport);
CREATE INDEX users_college ON users(college_id);
CREATE TABLE classes (
  id INTEGER PRIMARY KEY,
  teacher_id INTEGER NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  seats INTEGER NOT NULL,
  place TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','cancelled')),
  created_at INTEGER NOT NULL
);
CREATE INDEX classes_teacher ON classes(teacher_id, status);
ALTER TABLE sessions ADD COLUMN class_id INTEGER REFERENCES classes(id);
CREATE INDEX sessions_class ON sessions(class_id);
CREATE TABLE circles (
  id INTEGER PRIMARY KEY,
  created_by INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('open','active','ended')),
  created_at INTEGER NOT NULL
);
-- Each member teaches skill_id to the next position; the last teaches the first.
CREATE TABLE circle_members (
  circle_id INTEGER NOT NULL REFERENCES circles(id),
  position INTEGER NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  accepted INTEGER NOT NULL,
  PRIMARY KEY (circle_id, position)
);
CREATE INDEX circle_members_user ON circle_members(user_id);
CREATE TABLE instant_requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  skill_id INTEGER NOT NULL REFERENCES skills(id),
  topic TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','matched','ended')),
  session_id INTEGER REFERENCES sessions(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX instant_open ON instant_requests(status, skill_id);
CREATE TABLE session_notes (
  session_id INTEGER NOT NULL REFERENCES sessions(id),
  kind TEXT NOT NULL CHECK (kind IN ('plan','recap')),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, kind)
);
CREATE TABLE ai_uses (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL);
CREATE INDEX ai_uses_user ON ai_uses(user_id, created_at);
-- Rebuilt only to allow the 'bonus' kind.
CREATE TABLE ledger_new (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('welcome','spent','refund','earned','bonus')),
  session_id INTEGER REFERENCES sessions(id),
  created_at INTEGER NOT NULL
);
INSERT INTO ledger_new SELECT id, user_id, amount, kind, session_id, created_at FROM ledger;
DROP TABLE ledger;
ALTER TABLE ledger_new RENAME TO ledger;
CREATE INDEX ledger_user ON ledger(user_id);
`, `
CREATE TABLE questions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  handled_at INTEGER
);
`, `
CREATE TABLE photos (
  key TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  data BLOB NOT NULL
);
ALTER TABLE users ADD COLUMN photo TEXT;
ALTER TABLE users ADD COLUMN reminders INTEGER NOT NULL DEFAULT 1;
-- 0: none sent, 1: the day before is done, 2: the hour before is done.
ALTER TABLE sessions ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0;
ALTER TABLE classes ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0;
`];

export function openDb(path = ':memory:') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  tx(db, () => {
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    for (const sql of MIGRATIONS.slice(version)) db.exec(sql);
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
  const add = db.prepare('INSERT OR IGNORE INTO skills (name, category) VALUES (?, ?)');
  for (const [category, names] of Object.entries(STARTER_SKILLS)) {
    for (const name of names) add.run(name, category);
  }
  return db;
}

/** Runs fn in a transaction. fn must be synchronous. */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
