import { loadConfig } from '../config.js';
import { migrate, openDb } from './index.js';

const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
const ran = await migrate(db);
console.log(ran.length ? `Applied: ${ran.join(', ')}` : 'Database is up to date');
await db.close();
