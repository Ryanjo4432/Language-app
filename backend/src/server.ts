import { loadConfig } from './config.js';
import { migrate, openDb } from './db/index.js';
import { buildApp } from './app.js';
import { seedIfEmpty } from './seed/seed-lib.js';

const config = loadConfig();
const db = await openDb(config.databaseUrl);
await migrate(db);
// Dev convenience: load the bundled content on first run. In production run `npm run seed` explicitly
// (a full vocabulary takes a few minutes to insert, which must not block the server start).
if (config.nodeEnv !== 'production') await seedIfEmpty(db);

const app = await buildApp(db, config, { logger: true });
await app.listen({ port: config.port, host: '0.0.0.0' });

const shutdown = async () => {
  await app.close();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
