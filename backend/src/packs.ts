import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Db } from './db/index.js';

/**
 * A language pack is ONE file per (language to learn, language of the explanations):
 *   <packsDir>/de.en.<contentVersion>.json.gz
 * It contains every level (A1-C2), every word, its explanations and all 6 example sentences (A1 ... C2), so the app downloads it once
 * and then works offline. Packs are built from the database on first request (or with `npm run packs:build`) and cached on disk.
 */
export interface PackInfo {
  language: string; // language to learn, e.g. 'de'
  name: string; // English name
  nativeName: string;
  explanationLanguage: string; // language of the explanations inside the file (falls back to 'en')
  requestedLanguage: string; // what the user asked for (their primary language)
  complete: boolean; // false => some/all explanations are in the fallback language
  coverage: number; // 0..1 share of words translated into the requested language
  total: number;
  levels: Record<string, number>;
  version: string;
  sizeBytes: number; // size of the download (gzip)
  file: string;
}

const building = new Map<string, Promise<PackInfo | null>>();
const infoCache = new Map<string, PackInfo>();

async function contentVersion(db: Db): Promise<string> {
  const r = await db.query<{ value: string }>(`select value from content_meta where key = 'version'`);
  return r.rows[0]?.value ?? '0';
}

export function packPath(dir: string, language: string, ui: string, version: string): string {
  return join(dir, `${language}.${ui}.${version}.json.gz`);
}

async function build(db: Db, dir: string, language: string, requested: string, version: string): Promise<PackInfo | null> {
  const lang = (await db.query<{ code: string; name: string; native_name: string; learnable: boolean }>('select * from languages where code = $1', [language])).rows[0];
  if (!lang || !lang.learnable) return null;

  const stat = (
    await db.query<{ n: number; translated: number }>(
      `select count(*)::int as n,
              count(*) filter (where exists (select 1 from word_translations t where t.word_id = w.id and t.ui_lang = $2))::int as translated
         from words w
        where w.language_code = $1
          and exists (select 1 from word_translations t where t.word_id = w.id and t.ui_lang in ($2, 'en'))`,
      [language, requested],
    )
  ).rows[0]!;
  if (stat.n === 0) return null;
  const coverage = stat.translated / stat.n;
  const ui = requested === 'en' || coverage >= 0.5 ? requested : 'en';

  const words = await db.query<any>(
    `select w.id, w.lemma, w.article, w.pos, w.cefr_level as level, w.rank, w.definition,
            coalesce(t.translation, te.translation) as translation,
            coalesce(t.definition,  te.definition)  as "definitionUi"
       from words w
       left join word_translations t  on t.word_id  = w.id and t.ui_lang  = $2
       left join word_translations te on te.word_id = w.id and te.ui_lang = 'en'
      where w.language_code = $1 and (t.word_id is not null or te.word_id is not null)
      order by w.rank`,
    [language, ui],
  );
  const sentences = await db.query<any>(
    `select s.word_id as "wordId", s.cefr_level as level, s.text, coalesce(st.text, ste.text) as translation
       from sentences s
       join words w on w.id = s.word_id
       left join sentence_translations st  on st.sentence_id  = s.id and st.ui_lang  = $2
       left join sentence_translations ste on ste.sentence_id = s.id and ste.ui_lang = 'en'
      where w.language_code = $1
      order by s.word_id, s.position`,
    [language, ui],
  );
  const formRows = await db.query<{ word_id: number; forms: string[] }>(
    `select f.word_id, array_agg(f.form order by f.form) as forms
       from word_forms f join words w on w.id = f.word_id
      where w.language_code = $1 group by f.word_id`,
    [language],
  );
  const formsByWord = new Map(formRows.rows.map((r) => [r.word_id, r.forms]));
  const byWord = new Map<number, { level: string; text: string; translation: string }[]>();
  for (const s of sentences.rows) {
    const list = byWord.get(s.wordId) ?? [];
    list.push({ level: s.level, text: s.text, translation: s.translation ?? '' });
    byWord.set(s.wordId, list);
  }
  const levels: Record<string, number> = {};
  for (const w of words.rows) levels[w.level] = (levels[w.level] ?? 0) + 1;

  const body = {
    format: 1,
    language,
    name: lang.name,
    nativeName: lang.native_name,
    explanationLanguage: ui,
    version,
    total: words.rows.length,
    levels,
    words: words.rows.map((w) => ({ ...w, forms: formsByWord.get(w.id) ?? [], sentences: byWord.get(w.id) ?? [] })),
  };
  const gz = gzipSync(Buffer.from(JSON.stringify(body)), { level: 9 });
  mkdirSync(dir, { recursive: true });
  const file = packPath(dir, language, ui, version);
  writeFileSync(file + '.tmp', gz);
  // atomic replace; remove packs of older content versions
  rmSync(file, { force: true });
  writeFileSync(file, gz);
  rmSync(file + '.tmp', { force: true });
  for (const f of readdirSync(dir)) {
    if (f.startsWith(`${language}.${ui}.`) && f !== `${language}.${ui}.${version}.json.gz`) rmSync(join(dir, f), { force: true });
  }
  return {
    language,
    name: lang.name,
    nativeName: lang.native_name,
    explanationLanguage: ui,
    requestedLanguage: requested,
    complete: coverage >= 0.99,
    coverage: Math.round(coverage * 1000) / 1000,
    total: words.rows.length,
    levels,
    version,
    sizeBytes: gz.length,
    file,
  };
}

/** Returns the pack for `language` explained in `requested` (builds + caches it on first use). */
export async function ensurePack(db: Db, dir: string, language: string, requested: string): Promise<PackInfo | null> {
  const version = await contentVersion(db);
  const key = `${dir}|${language}|${requested}`;
  const cached = infoCache.get(key);
  if (cached && cached.version === version && existsSync(cached.file)) return cached;
  const running = building.get(`${key}|${version}`);
  if (running) return running;
  const job = build(db, dir, language, requested, version)
    .then((info) => {
      if (info) infoCache.set(key, info);
      return info;
    })
    .finally(() => building.delete(`${key}|${version}`));
  building.set(`${key}|${version}`, job);
  return job;
}

/** All packs a user whose primary language is `known` can learn (never the language they already know). */
export async function listPacks(db: Db, dir: string, known: string): Promise<PackInfo[]> {
  const langs = await db.query<{ code: string }>(
    `select code from languages where learnable and code <> $1 order by name`,
    [known],
  );
  const out: PackInfo[] = [];
  for (const l of langs.rows) {
    const p = await ensurePack(db, dir, l.code, known);
    if (p) out.push(p);
  }
  return out;
}

export function etagOf(info: PackInfo): string {
  return '"' + createHash('sha1').update(`${info.language}.${info.explanationLanguage}.${info.version}`).digest('hex').slice(0, 16) + '"';
}

export function packFileSize(file: string): number {
  return statSync(file).size;
}
