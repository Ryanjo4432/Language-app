import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPgliteDb, migrate } from '../src/db/index.js';
import { loadUiStrings } from '../src/i18n.js';

const dir = 'src/i18n';
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, string>;
const placeholders = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join(',');

test('every interface language has all texts, no extras, and the same {placeholders} as English', () => {
  const en = read('en.json');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'en.json');
  assert.ok(files.length >= 8, 'expected the 8 translations');
  for (const f of files) {
    const own = read(f);
    assert.deepEqual(Object.keys(en).filter((k) => !(k in own)), [], `${f}: missing keys`);
    assert.deepEqual(Object.keys(own).filter((k) => !(k in en)), [], `${f}: unknown keys`);
    for (const k of Object.keys(en)) {
      assert.ok(String(own[k]).trim(), `${f}: ${k} is empty`);
      assert.equal(placeholders(own[k]!), placeholders(en[k]!), `${f}: placeholders differ in ${k}`);
    }
  }
});

test('the app bundles the same English file as the backend', () => {
  assert.deepEqual(JSON.parse(readFileSync('../mobile/src/i18n/en.json', 'utf8')), read('en.json'));
});

test('gaps in a translation are filled with English', () => {
  const m = loadUiStrings(dir);
  assert.equal(m.get('es')!.strings['home.today'], 'Hoy');
  assert.equal(m.get('en')!.missing, 0);
});

test('GET /v1/strings: list, one language, 304 and 404', async () => {
  const db = await createPgliteDb();
  await migrate(db);
  const app = await buildApp(db, loadConfig({ jwtSecret: 'x'.repeat(40) }));
  const list = (await app.inject({ url: '/v1/strings' })).json();
  assert.deepEqual(list.languages.map((l: any) => l.code).sort(), ['ar', 'en', 'es', 'fr', 'hi', 'it', 'pt', 'ru', 'tr']);
  assert.ok(list.languages.every((l: any) => l.missing === 0));

  const es = await app.inject({ url: '/v1/strings/es' });
  assert.equal(es.statusCode, 200);
  assert.equal(es.json().strings['tab.settings'], 'Ajustes');
  const again = await app.inject({ url: '/v1/strings/es', headers: { 'if-none-match': es.headers.etag as string } });
  assert.equal(again.statusCode, 304);
  assert.equal((await app.inject({ url: '/v1/strings/xx' })).statusCode, 404);
  assert.equal((await app.inject({ url: '/v1/strings/EN!' })).statusCode, 400);
  await app.close();
  await db.close();
});
