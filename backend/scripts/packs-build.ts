// Pre-build the single-file language packs (otherwise they are built on the first request).
//   npm run packs:build                 -> every learnable language x every explanation language that has translations
//   npm run packs:build -- --ui en,es
// Run it after `npm run seed` (e.g. in your deploy step) so the first user does not wait.
import { loadConfig } from '../src/config.js';
import { migrate, openDb } from '../src/db/index.js';
import { ensurePack } from '../src/packs.js';
import { parseArgs } from './content/util.js';

const a = parseArgs(process.argv.slice(2));
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const langs = (await db.query<{ code: string }>('select code from languages where learnable')).rows.map((r) => r.code);
const uis = a.ui
  ? String(a.ui).split(',')
  : (await db.query<{ ui_lang: string }>('select distinct ui_lang from word_translations')).rows.map((r) => r.ui_lang);
for (const l of langs) {
  for (const ui of uis) {
    if (ui === l) continue;
    const p = await ensurePack(db, cfg.packsDir, l, ui);
    if (p) console.log(`${l} <- ${ui}: ${p.total} words, ${(p.sizeBytes / 1024 / 1024).toFixed(2)} MB gzip, explanations: ${p.explanationLanguage}${p.complete ? '' : ' (incomplete)'}`);
  }
}
await db.close();
