# SkillBridge

A peer-to-peer skill exchange for students. Teach what you know, earn credits, and spend them learning from someone else.

## What it does

- **Profiles:** add a photo and list the skills you can teach and the ones you want to learn, each with a level.
- **Matching:** people who can teach what you want, and want what you teach, come first.
- **Skill circles:** when no direct swap exists, finds 3 or 4 people who can each teach the next one.
- **Instant help:** asks everyone online who teaches a skill. The first to accept starts a 30-minute call.
- **Group classes:** one teacher, several learners, 1 credit an hour each.
- **Video calls:** built in, with a whiteboard and screen sharing, for up to 6 people.
- **Skill passport:** an optional public page of what someone has taught.
- **Skills in demand:** wanted and taught counts, with a bonus credit for scarce skills.
- **AI session helper:** session plans, recaps and practice questions, written by Claude.
- **Credits:** new members get 4. One credit is 30 minutes of someone's time.
- **Help requests:** post what you're stuck on and let others offer a time.
- **Scheduling:** book, accept, decline, reschedule or cancel. Double bookings are blocked. Any confirmed session or class can be added to a calendar app.
- **Reminders:** a day and an hour before each session, in the app and by email if email is set up.
- **Messages and notifications:** delivered live.
- **Reviews:** both people can rate a completed session.
- **Accounts:** email confirmation, password reset, email updates, data download and account deletion.
- **Dark mode:** follows the device, or choose light or dark.
- **Safety:** block or report anyone. Admins handle reports, settle disputed sessions, remove reviews and suspend accounts.

### How credits move

1. When a session is accepted, the learner's credits are held.
2. When the learner confirms it happened, the teacher is paid.
3. If the learner doesn't answer, the teacher is paid 3 days after the session ends.
4. Cancelling or rescheduling before the start returns the credits.
5. If something went wrong, the learner can report a problem. The credits stay on hold until the teacher refunds them, the learner confirms, or an admin decides.

## The public site

`frontend/src/site` holds the landing page and the pages it links to. `content.ts` has the words and facts: change it whenever a rule in `backend/src` changes. The 3D scenes are drawn in code in `site/three`, and load only on public pages. Browsers that can't draw 3D show the pictures in `frontend/public/site`, which also holds the app screenshots (`shot-*.webp`, with made-up people).

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is no separate database to install.

```bash
npm install
npm run seed   # optional: adds demo students to an empty database
npm run dev
```

Open http://localhost:5173. The demo emails and password are in [backend/src/seed.js](backend/src/seed.js). Asha is also an admin.

Without an email service, new accounts count as confirmed and password reset links are printed in the terminal.

To start over, stop the app and delete the `backend/data` folder.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API (port 3001) and the website (port 5173), reloading on changes |
| `npm test` | Tests the API: accounts, credits, sessions, requests, messages |
| `npm run typecheck` / `npm run lint` | Checks the frontend code |
| `npm run make-admin -- someone@example.com` | Gives an existing account the admin area |
| `npm run backup -- [folder]` | Saves a copy of the database, safe while the app runs |
| `npm run build` then `npm start` | Runs the finished app from one server on port 3001 |

## Put it online

You need a host that runs Node or Docker and keeps files between restarts, a domain with HTTPS, and an email provider that gives you an SMTP address.

1. Copy `.env.example` to `.env` and fill it in, or set the same variables on your host.
2. Start it, either way:
   - **Node:** `npm ci`, `npm run build`, `npm start`
   - **Docker:** `docker build -t skillbridge .` then `docker run -d --restart unless-stopped --env-file .env -p 3001:3001 -v skillbridge-data:/data skillbridge`. Docker keeps quotes in `.env` values, so remove them there.
3. Sign up on the live site, then make yourself an admin with `npm run make-admin -- you@example.com` (in Docker: `docker exec <container> node backend/src/make-admin.js you@example.com`).
4. Schedule a daily backup (`npm run backup`, or `node backend/src/backup.js` in the container) and copy the files off the server.
5. Read the drafts in `frontend/src/pages/Legal.tsx` and have them checked for your country before launch.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | not set | Set to `production`. The app then refuses to start until the next four are set. |
| `APP_URL` | `http://localhost:3001` | The address people open, used in emailed links |
| `SMTP_URL` | not set | Your email provider, as `smtps://user:password@host:465` |
| `MAIL_FROM` | not set | The sender, such as `SkillBridge <no-reply@example.com>` |
| `SUPPORT_EMAIL` | not set | Shown in the footer and legal pages |
| `STUN_URL`, `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` | not set | Needed for video calls between different networks. Without them, calls mostly work only on the same network. |
| `ANTHROPIC_API_KEY` | not set | Turns on the AI helper |
| `AI_MODEL` | `claude-opus-5-6` | The model the helper uses |
| `PORT` | `3001` | Port to listen on |
| `DB_PATH` | `backend/data/skillbridge.db` | Where the database file lives. Put it on a persistent disk. |
| `TRUST_PROXY` | not set | Set to `1` behind one reverse proxy, as on most hosts, so secure cookies and rate limits work |

Use a host that serves HTTP/2, as most do with HTTPS: each open tab holds one live connection, and older HTTP allows only 6.

Run a single copy of the server: live updates and rate limits are kept in memory. Existing databases are upgraded when the app starts.

## How it's built

- **Frontend:** React, TypeScript, Tailwind CSS, Vite
- **Backend:** Node.js, Express, SQLite (built into Node)
- **Live updates:** server-sent events

```
backend/src/app.js        API routes
backend/src/sessions.js   Session and credit rules
backend/src/features.js   Circles, instant help, classes, calls, passport, AI helper limits
backend/src/community.js  Colleges and contact messages
backend/src/ai.js         Claude
backend/src/admin-routes.js  Moderation
backend/src/db.js         Database tables and upgrades
backend/src/mail.js       Emails
backend/test/             API tests
frontend/src/pages/       One file per page
```
