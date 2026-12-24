import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { DB_PATH, openDb } from './db.js';
import { claudeHelper } from './ai.js';
import { consoleMailer, smtpMailer } from './mail.js';

const dev = process.argv.includes('--dev');
const { env } = process;
// In development the Vite proxy expects 3001, so a PORT meant for the web page is ignored.
const port = dev ? 3001 : Number(env.PORT) || 3001;

if (env.NODE_ENV === 'production') {
  const missing = ['APP_URL', 'SMTP_URL', 'MAIL_FROM', 'SUPPORT_EMAIL'].filter((name) => !env[name]);
  if (missing.length) {
    console.error(`Set ${missing.join(', ')} before running in production. See "Put it online" in README.md.`);
    process.exit(1);
  }
}

const iceServers = [];
if (env.STUN_URL) iceServers.push({ urls: env.STUN_URL });
if (env.TURN_URL) iceServers.push({ urls: env.TURN_URL, username: env.TURN_USERNAME, credential: env.TURN_PASSWORD });

if (env.NODE_ENV === 'production' && !env.TURN_URL) console.warn('TURN_URL is not set, so built-in video calls will fail for many people on different networks.');

const db = openDb(DB_PATH);
const app = createApp(db, {
  staticDir: fileURLToPath(new URL('../../frontend/dist', import.meta.url)),
  // Number of reverse proxies in front of the app, so client IPs and HTTPS are detected correctly.
  trustProxy: Number(env.TRUST_PROXY) || undefined,
  appUrl: env.APP_URL || `http://localhost:${dev ? 5173 : port}`,
  supportEmail: env.SUPPORT_EMAIL,
  ai: env.ANTHROPIC_API_KEY ? claudeHelper({ model: env.AI_MODEL || undefined }) : null,
  iceServers,
  mail: env.SMTP_URL ? smtpMailer(env.SMTP_URL, env.MAIL_FROM) : consoleMailer,
});

const settle = () => {
  try { app.locals.settle(); } catch (err) { console.error(err); }
};
settle();
const timer = setInterval(settle, 5 * 60 * 1000);

const server = app.listen(port, () => console.log(`SkillBridge is running on http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    clearInterval(timer);
    app.locals.closeStreams();
    server.close(() => { db.close(); process.exit(0); });
  });
}
