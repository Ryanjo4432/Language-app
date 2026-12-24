import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadWords, seedAll } from '../src/seed/seed-lib.js';
import { createPgliteDb, migrate } from '../src/db/index.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { validateDir } from '../scripts/content/validate.js';
import { csvToForms, csvToWords, isFormsCsv, parseCsv } from '../scripts/content/import-csv.js';

test('the shipped word files are valid: 4000+ unique words A1-C2, 6 unique sentences A1-C2 each', () => {
  const r = validateDir('src/seed/data');
  assert.deepEqual(r.errors, []);
  const de = loadWords('src/seed/data').byLang.get('de')!;
  assert.ok(de.length >= 4000, `expected at least 4000 words, got ${de.length}`);
  assert.ok(de.every((w) => w.s.length === 6 && w.tr.en));
  assert.deepEqual(de[0].s.map((s) => s[0]), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  // every word only once (ignoring upper/lower case) and every example sentence only once
  const lemmas = de.map((w) => w.lemma.toLowerCase());
  assert.equal(new Set(lemmas).size, lemmas.length, 'duplicate word');
  const sentences = de.flatMap((w) => w.s.map((s) => s[1]));
  assert.equal(new Set(sentences).size, sentences.length, 'duplicate example sentence');
  assert.deepEqual([...new Set(de.map((w) => w.level))].sort(), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
});

test('validator catches broken content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lexi-val-'));
  copyFileSync('src/seed/data/languages.json', join(dir, 'languages.json'));
  writeFileSync(
    join(dir, 'de.words.json'),
    JSON.stringify({
      language: 'de',
      words: [
        { lemma: 'Haus', article: null, pos: 'noun', level: 'A1', definition: 'Ein Gebäude.', tr: { en: ['house', 'x'] }, s: [['A1', 'Das Haus.', { en: 'The house.' }]] },
        { lemma: 'gehen', article: null, pos: 'verb', level: 'Z9', definition: '', tr: {}, s: [] },
        {
          lemma: 'Tisch', article: 'der', pos: 'noun', level: 'C2', definition: 'Ein Möbelstück.', tr: { en: ['table', 'x'] },
          // six sentences, but C2 and C1 swapped
          s: ['A1', 'A2', 'B1', 'B2', 'C2', 'C1'].map((l, i) => [l, `Der Tisch ${i}.`, { en: `The table ${i}.` }]),
        },
      ],
    }),
  );
  const r = validateDir(dir);
  assert.ok(r.errors.some((e) => e.includes('need article') || e.includes('article der')));
  assert.ok(r.errors.some((e) => e.includes('exactly 6 example sentences')));
  assert.ok(r.errors.some((e) => e.includes('level must be one of')));
  assert.ok(r.errors.some((e) => e.includes('definition')));
  assert.ok(r.errors.some((e) => e.includes('(Tisch): sentence 5: level must be C1')));
  assert.ok(r.errors.some((e) => e.includes('(Tisch): sentence 6: level must be C2')));
  assert.ok(!r.errors.some((e) => e.includes('(Tisch): level must be one of')), 'C2 is a valid word level');
});

test('CSV import handles quotes, commas, semicolons and builds the word format', () => {
  const header = ['lemma', 'article', 'pos', 'level', 'definition', 'translation_en', 'explanation_en'];
  for (let i = 1; i <= 6; i++) header.push(`s${i}_level`, `s${i}_text`, `s${i}_en`);
  const row = ['Haus', 'das', 'Noun', 'c2', 'Ein Gebäude, in dem man wohnt.', 'house', 'A building, where people "live".'];
  ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].forEach((l, i) => row.push(l, `Satz ${i + 1}, mit Komma`, `Sentence ${i + 1}`));
  const quote = (c: string) => `"${c.replace(/"/g, '""')}"`;
  const csv = '﻿' + [header.join(','), row.map(quote).join(',')].join('\r\n') + '\r\n';
  const words = csvToWords(csv);
  assert.equal(words.length, 1);
  assert.equal(words[0]!.pos, 'noun');
  assert.equal(words[0]!.level, 'C2');
  assert.deepEqual(words[0]!.tr.en, ['house', 'A building, where people "live".']);
  assert.equal(words[0]!.s.length, 6);
  assert.deepEqual(words[0]!.s.map((s) => s[0]), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  assert.equal(words[0]!.s[5]![1], 'Satz 6, mit Komma');
  // European Excel exports use ;
  assert.deepEqual(parseCsv('a;b;c\n1;"x;y";3'), [['a', 'b', 'c'], ['1', 'x;y', '3']]);

  // end to end: the imported file validates
  const dir = mkdtempSync(join(tmpdir(), 'lexi-imp-'));
  copyFileSync('src/seed/data/languages.json', join(dir, 'languages.json'));
  writeFileSync(join(dir, 'de.imported.words.json'), JSON.stringify({ language: 'de', words }));
  assert.deepEqual(validateDir(dir).errors, []);
  mkdirSync(join(dir, 'x'));
});

test('forms: CSV import, validation of unknown words, and the pack carries the forms', async () => {
  const csv = ['lemma,pos,forms', 'Haus,noun,Hauses|Häuser|Häusern', ''].join('\n');
  assert.equal(isFormsCsv(csv), true);
  assert.deepEqual(csvToForms(csv), { 'Haus|noun': ['Hauses', 'Häuser', 'Häusern'] });

  const dir = mkdtempSync(join(tmpdir(), 'lexi-forms-'));
  copyFileSync('src/seed/data/languages.json', join(dir, 'languages.json'));
  copyFileSync('src/seed/data/de.words.json', join(dir, 'de.words.json'));
  writeFileSync(join(dir, 'de.forms.json'), JSON.stringify({ language: 'de', forms: { 'Haus|noun': ['Häuser'], 'Nope|noun': ['x'] } }));
  assert.ok(validateDir(dir).errors.some((e) => e.includes('"Nope|noun" is not a word')));

  writeFileSync(join(dir, 'de.forms.json'), JSON.stringify({ language: 'de', forms: { 'Haus|noun': ['Hauses', 'Häuser'] } }));
  const db = await createPgliteDb();
  await migrate(db);
  await seedAll(db, dir);
  const app = await buildApp(db, loadConfig({ jwtSecret: 'x'.repeat(40), packsDir: join(dir, 'packs') }));
  const pack = JSON.parse(gunzipSync((await app.inject({ url: '/v1/packs/de?known=en' })).rawPayload).toString('utf8'));
  const haus = pack.words.find((w: any) => w.lemma === 'Haus');
  assert.deepEqual(haus.forms, ['haus', 'hauses', 'häuser']); // lemma is added automatically, all lower case
  const wasser = pack.words.find((w: any) => w.lemma === 'Wasser');
  assert.deepEqual(wasser.forms, ['wasser']);
  await app.close();
  await db.close();
});
