// Writes a consistent copy of the database, safe while the app is running: npm run backup -- [folder]
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DB_PATH, openDb } from './db.js';

const folder = resolve(process.env.INIT_CWD ?? '.', process.argv[2] ?? join(dirname(DB_PATH), 'backups'));
mkdirSync(folder, { recursive: true });
const file = join(folder, `skillbridge-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
openDb(DB_PATH).prepare('VACUUM INTO ?').run(file);
console.log(`Saved ${file}`);
