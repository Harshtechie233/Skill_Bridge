// Gives an existing account access to the admin area: npm run make-admin -- someone@example.com
import { DB_PATH, openDb } from './db.js';

const email = process.argv[2];
if (!email) {
  console.error('Usage: npm run make-admin -- someone@example.com');
  process.exit(1);
}
const { changes } = openDb(DB_PATH).prepare('UPDATE users SET is_admin = 1 WHERE email = ? AND deleted_at IS NULL').run(email.trim());
console.log(changes ? `${email} is now an admin.` : `No account uses ${email}. Sign up with it first.`);
process.exit(changes ? 0 : 1);
