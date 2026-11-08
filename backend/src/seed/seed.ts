import { loadConfig } from '../config.js';
import { migrate, openDb } from '../db/index.js';
import { seedAll } from './seed-lib.js';

const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const r = await seedAll(db);
console.log(`Seeded/updated ${r.words} words`);
await db.close();
