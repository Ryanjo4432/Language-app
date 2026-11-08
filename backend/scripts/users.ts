// List the latest users with their premium flag.   npm run users
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db/index.js';

const db = await openDb(loadConfig().databaseUrl);
const { rows } = await db.query(
  `select id, email, is_premium, premium_source, created_at from users order by created_at desc limit 30`,
);
console.table(rows);
await db.close();
