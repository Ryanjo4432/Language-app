// Make a user premium (or not) - for TESTING.
//   npm run premium -- <user-id-or-email> on
//   npm run premium -- <user-id-or-email> off
// 1) If the dev server is running it uses the admin API (needs ADMIN_TOKEN in .env).
// 2) Otherwise it writes to the database directly (DATABASE_URL, or the embedded dev DB).
//    The embedded dev DB can only be opened by ONE process: stop the server first, or use docker-compose Postgres.
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db/index.js';
import { UUID_RE, setPremium } from '../src/users.js';

const [who, state] = process.argv.slice(2);
if (!who || !['on', 'off'].includes(state ?? '')) {
  console.log('Usage: npm run premium -- <user-id-or-email> on|off');
  process.exit(1);
}
const premium = state === 'on';
const cfg = loadConfig();

if (cfg.adminToken) {
  try {
    const res = await fetch(`http://localhost:${cfg.port}/v1/admin/users/${encodeURIComponent(who)}/premium`, {
      method: 'POST',
      headers: { 'x-admin-token': cfg.adminToken, 'content-type': 'application/json' },
      body: JSON.stringify({ premium }),
      signal: AbortSignal.timeout(3000),
    });
    const text = await res.text();
    if (res.ok) {
      console.log(`Via running server: ${text}`);
      process.exit(0);
    }
    console.error(`Server answered ${res.status}: ${text}`);
    process.exit(1);
  } catch {
    console.log('Server not reachable, writing to the database directly...');
  }
}

const db = await openDb(cfg.databaseUrl);
const { rows } = await db.query<{ id: string }>(
  UUID_RE.test(who) ? 'select id from users where id = $1' : 'select id from users where email = $1',
  [who],
);
if (!rows[0]) {
  console.error('User not found. Run `npm run users` to list users.');
  process.exit(1);
}
await setPremium(db, rows[0].id, premium, 'manual');
console.log(`User ${rows[0].id} is now ${premium ? 'PREMIUM' : 'FREE'}`);
await db.close();
