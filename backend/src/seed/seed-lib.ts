import { readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db/index.js';

const defaultDataDir = join(dirname(fileURLToPath(import.meta.url)), 'data');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const SEED_CHUNK = 200; // words per statement when filling the database

export interface SeedWord {
  lemma: string;
  article: string | null;
  pos: string;
  level: string;
  definition: string;
  tr: Record<string, [string, string]>;
  s: [string, string, Record<string, string>][];
}
interface SeedFile {
  language: string;
  words: SeedWord[];
}

/**
 * Loads every `*.words.json` of `dataDir`. Files are merged per language:
 *  - the same lemma+pos in several files is merged (first file wins for text, translations are combined),
 *    so `de.words.json` (hand-written) wins over `de.generated.words.json`, and translation-only files can add UI languages;
 *  - rank = position after sorting by CEFR level, keeping the original order (frequency order) inside a level.
 */
export function loadWords(dataDir = defaultDataDir): {
  files: string[];
  raw: string;
  byLang: Map<string, (SeedWord & { rank: number })[]>;
  forms: Map<string, Map<string, string[]>>;
} {
  const files = readdirSync(dataDir)
    .filter((f) => f.endsWith('.words.json'))
    // hand-written first, generated after
    .sort((a, b) => Number(a.includes('.generated.')) - Number(b.includes('.generated.')) || a.localeCompare(b));
  let raw = '';
  const merged = new Map<string, Map<string, SeedWord & { order: number }>>();
  let order = 0;
  for (const f of files) {
    const text = readFileSync(join(dataDir, f), 'utf8');
    raw += text;
    const file = JSON.parse(text) as SeedFile;
    const m = merged.get(file.language) ?? new Map();
    merged.set(file.language, m);
    for (const w of file.words) {
      const key = `${w.lemma}|${w.pos}`;
      const have = m.get(key);
      if (!have) {
        m.set(key, { ...w, tr: { ...w.tr }, s: w.s.map(([l, t, tr]) => [l, t, { ...tr }]), order: order++ });
      } else {
        for (const [ui, v] of Object.entries(w.tr)) have.tr[ui] ??= v;
        w.s.forEach(([, , tr], i) => {
          if (have.s[i]) for (const [ui, t] of Object.entries(tr)) have.s[i]![2][ui] ??= t;
        });
      }
    }
  }
  // inflected forms: { "language": "de", "forms": { "Haus|noun": ["Hauses", "Häuser"] } }
  const forms = new Map<string, Map<string, string[]>>();
  for (const f of readdirSync(dataDir).filter((x) => x.endsWith('.forms.json')).sort()) {
    const text = readFileSync(join(dataDir, f), 'utf8');
    raw += text;
    const file = JSON.parse(text) as { language: string; forms: Record<string, string[]> };
    const m = forms.get(file.language) ?? new Map<string, string[]>();
    forms.set(file.language, m);
    for (const [key, list] of Object.entries(file.forms)) m.set(key, [...new Set([...(m.get(key) ?? []), ...list])]);
  }

  const byLang = new Map<string, (SeedWord & { rank: number })[]>();
  for (const [lang, m] of merged) {
    const sorted = [...m.values()].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order);
    byLang.set(lang, sorted.map((w, i) => ({ ...w, rank: i + 1 })));
  }
  return { files, raw, byLang, forms };
}

/** Idempotent: safe to run many times. Adds new words, updates changed ones. */
export async function seedAll(db: Db, dataDir = defaultDataDir): Promise<{ words: number }> {
  const languages = JSON.parse(readFileSync(join(dataDir, 'languages.json'), 'utf8')) as {
    code: string;
    name: string;
    nativeName: string;
    learnable: boolean;
    uiSupported: boolean;
  }[];
  const { raw, byLang, forms } = loadWords(dataDir);
  const hash = createHash('sha1').update(raw).digest('hex').slice(0, 12);
  let total = 0;

  await db.tx(async (t) => {
    for (const l of languages) {
      await t.query(
        `insert into languages (code, name, native_name, learnable, ui_supported) values ($1,$2,$3,$4,$5)
         on conflict (code) do update set name = excluded.name, native_name = excluded.native_name,
           learnable = excluded.learnable, ui_supported = excluded.ui_supported`,
        [l.code, l.name, l.nativeName, l.learnable, l.uiSupported],
      );
    }
    for (const [lang, words] of byLang) {
      // a few statements per chunk of words instead of one statement per row
      for (let at = 0; at < words.length; at += SEED_CHUNK) {
        const chunk = words.slice(at, at + SEED_CHUNK);
        const { rows } = await t.query<{ id: number; lemma: string; pos: string }>(
          `insert into words (language_code, lemma, article, pos, cefr_level, rank, definition)
           select $1, * from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::int[], $7::text[])
           on conflict (language_code, lemma, pos) do update set
             article = excluded.article, cefr_level = excluded.cefr_level, rank = excluded.rank, definition = excluded.definition
           returning id, lemma, pos`,
          [lang, chunk.map((w) => w.lemma), chunk.map((w) => w.article), chunk.map((w) => w.pos), chunk.map((w) => w.level), chunk.map((w) => w.rank), chunk.map((w) => w.definition)],
        );
        const idOf = new Map(rows.map((r) => [`${r.lemma}|${r.pos}`, r.id]));
        const ids = chunk.map((w) => idOf.get(`${w.lemma}|${w.pos}`)!);

        const tr = chunk.flatMap((w, i) => Object.entries(w.tr).map(([ui, [translation, definition]]) => ({ id: ids[i]!, ui, translation, definition })));
        await t.query(
          `insert into word_translations (word_id, ui_lang, translation, definition)
           select * from unnest($1::int[], $2::text[], $3::text[], $4::text[])
           on conflict (word_id, ui_lang) do update set translation = excluded.translation, definition = excluded.definition`,
          [tr.map((x) => x.id), tr.map((x) => x.ui), tr.map((x) => x.translation), tr.map((x) => x.definition)],
        );

        // inflected forms (the lemma itself is always a form)
        const wordForms = chunk.flatMap((w, i) =>
          [...new Set([w.lemma, ...(forms.get(lang)?.get(`${w.lemma}|${w.pos}`) ?? [])].map((x) => x.toLowerCase()))].map((form) => ({ id: ids[i]!, form })),
        );
        await t.query('delete from word_forms where word_id = any($1::int[])', [ids]);
        await t.query('insert into word_forms (word_id, form) select * from unnest($1::int[], $2::text[]) on conflict do nothing', [
          wordForms.map((x) => x.id),
          wordForms.map((x) => x.form),
        ]);

        const sent = chunk.flatMap((w, i) => w.s.map(([level, text, translations], k) => ({ id: ids[i]!, position: k + 1, level, text, translations })));
        const stored = await t.query<{ id: number; word_id: number; position: number }>(
          `insert into sentences (word_id, position, cefr_level, text)
           select * from unnest($1::int[], $2::int[], $3::text[], $4::text[])
           on conflict (word_id, position) do update set cefr_level = excluded.cefr_level, text = excluded.text
           returning id, word_id, position`,
          [sent.map((x) => x.id), sent.map((x) => x.position), sent.map((x) => x.level), sent.map((x) => x.text)],
        );
        const sentenceId = new Map(stored.rows.map((r) => [`${r.word_id}|${r.position}`, r.id]));
        const st = sent.flatMap((x) => Object.entries(x.translations).map(([ui, text]) => ({ id: sentenceId.get(`${x.id}|${x.position}`)!, ui, text })));
        await t.query(
          `insert into sentence_translations (sentence_id, ui_lang, text)
           select * from unnest($1::int[], $2::text[], $3::text[])
           on conflict (sentence_id, ui_lang) do update set text = excluded.text`,
          [st.map((x) => x.id), st.map((x) => x.ui), st.map((x) => x.text)],
        );
        // a word that has fewer sentences than before keeps no leftovers
        await t.query(
          `delete from sentences s using unnest($1::int[], $2::int[]) as n(word_id, total) where s.word_id = n.word_id and s.position > n.total`,
          [ids, chunk.map((w) => w.s.length)],
        );
        total += chunk.length;
      }
    }
    await t.query(
      `insert into content_meta (key, value) values ('version', $1)
       on conflict (key) do update set value = excluded.value`,
      [hash],
    );
  });
  return { words: total };
}

/** Seeds an empty database, and re-seeds when the word files changed since the last seed. */
export async function seedIfEmpty(db: Db, dataDir = defaultDataDir): Promise<void> {
  const { rows } = await db.query<{ n: number }>('select count(*)::int as n from words');
  const hash = createHash('sha1').update(loadWords(dataDir).raw).digest('hex').slice(0, 12);
  const meta = await db.query<{ value: string }>(`select value from content_meta where key = 'version'`);
  if (rows[0]!.n === 0 || meta.rows[0]?.value !== hash) {
    const r = await seedAll(db, dataDir);
    console.log(`Seeded ${r.words} words`);
  }
}
