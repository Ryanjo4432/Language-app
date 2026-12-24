import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPgliteDb, migrate, type Db } from '../src/db/index.js';
import { loadWords, seedAll } from '../src/seed/seed-lib.js';

// expected numbers come from the shipped word file, so adding words needs no test change
const DE = loadWords('src/seed/data').byLang.get('de')!;
const DE_LEVELS = DE.reduce<Record<string, number>>((acc, w) => ((acc[w.level] = (acc[w.level] ?? 0) + 1), acc), {});
import { gunzipSync } from 'node:zlib';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let app: FastifyInstance;
let db: Db;
let token = '';
let userId = '';
const ADMIN = 'test-admin-token-123456';
const RC = 'rc-webhook-secret';

const auth = () => ({ authorization: `Bearer ${token}` });

before(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await seedAll(db);
  app = await buildApp(
    db,
    loadConfig({ adminToken: ADMIN, revenueCatWebhookAuth: RC, jwtSecret: 'x'.repeat(40), revenueCatSecretKey: null, packsDir: mkdtempSync(join(tmpdir(), 'lexi-packs-')) }),
  );
});
after(async () => {
  await app.close();
  await db.close();
});

test('legal pages are served', async () => {
  for (const p of ['/privacy', '/terms', '/delete-account', '/support']) {
    const r = await app.inject({ url: p });
    assert.equal(r.statusCode, 200, p);
    assert.match(r.headers['content-type'] as string, /text\/html/);
  }
});

test('anonymous signup + /me', async () => {
  const r = await app.inject({ method: 'POST', url: '/v1/auth/anonymous', payload: { uiLang: 'de-DE' } });
  assert.equal(r.statusCode, 201);
  const b = r.json();
  token = b.token;
  userId = b.user.id;
  assert.equal(b.user.isPremium, false);
  assert.equal(b.user.uiLang, 'de');
  const me = await app.inject({ url: '/v1/me', headers: auth() });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().user.id, userId);
  assert.equal((await app.inject({ url: '/v1/me' })).statusCode, 401);
});

test('update settings validates daily goal', async () => {
  const ok = await app.inject({ method: 'PATCH', url: '/v1/me', headers: auth(), payload: { dailyGoal: 20, uiLang: 'en', startLevel: 'A2' } });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().user.dailyGoal, 20);
  const bad = await app.inject({ method: 'PATCH', url: '/v1/me', headers: auth(), payload: { dailyGoal: 15 } });
  assert.equal(bad.statusCode, 400);
});

async function downloadPack(lang: string, known: string) {
  const r = await app.inject({ url: `/v1/packs/${lang}?known=${known}` });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['content-encoding'], 'gzip');
  return { res: r, pack: JSON.parse(gunzipSync(r.rawPayload).toString('utf8')) };
}

test('language list: primary language is never offered as a language to learn', async () => {
  const langs = (await app.inject({ url: '/v1/languages' })).json().languages;
  assert.ok(langs.some((l: any) => l.code === 'en' && l.uiSupported));
  const forEnglish = (await app.inject({ url: '/v1/packs?known=en' })).json();
  assert.deepEqual(forEnglish.packs.map((p: any) => p.language), ['de']);
  assert.equal(forEnglish.packs[0].total, DE.length);
  assert.equal(forEnglish.packs[0].complete, true);
  assert.ok(forEnglish.packs[0].sizeBytes > 1000);
  // a German speaker must not be offered German
  const forGerman = (await app.inject({ url: '/v1/packs?known=de' })).json();
  assert.deepEqual(forGerman.packs, []);
  assert.equal((await app.inject({ url: '/v1/packs/de?known=de' })).statusCode, 400);
  assert.equal((await app.inject({ url: '/v1/packs/xx?known=en' })).statusCode, 404);
});

test('language pack is one whole file with every level', async () => {
  const { res, pack } = await downloadPack('de', 'en');
  assert.equal(pack.language, 'de');
  assert.equal(pack.words.length, DE.length);
  assert.deepEqual(pack.levels, DE_LEVELS);
  assert.deepEqual(Object.keys(pack.levels).sort(), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']); // words on every level A1 ... C2
  assert.equal(pack.words[0].lemma, 'Haus');
  assert.deepEqual(pack.words[0].sentences.map((s: any) => s.level), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  // conditional request
  const again = await app.inject({ url: '/v1/packs/de?known=en', headers: { 'if-none-match': res.headers.etag as string } });
  assert.equal(again.statusCode, 304);
  // a language without translations falls back to English explanations and says so
  const es = (await app.inject({ url: '/v1/packs?known=es' })).json().packs[0];
  assert.equal(es.explanationLanguage, 'en');
  assert.equal(es.complete, false);
  assert.equal((await downloadPack('de', 'es')).pack.words[0].translation, 'house');
});

test('sync learned words is idempotent', async () => {
  const ids = (await downloadPack('de', 'en')).pack.words.slice(0, 3).map((w: any) => w.id);
  const items = ids.map((wordId: number) => ({ wordId, learnedAt: new Date().toISOString(), weekKey: '2026-W45' }));
  for (let i = 0; i < 2; i++) {
    const r = await app.inject({ method: 'POST', url: '/v1/sync/learned', headers: auth(), payload: { items } });
    assert.equal(r.statusCode, 200);
  }
  const got = await app.inject({ url: '/v1/sync/learned', headers: auth() });
  assert.equal(got.json().items.length, 3);
});

test('premium: manual admin toggle', async () => {
  const noAuth = await app.inject({ method: 'POST', url: `/v1/admin/users/${userId}/premium`, payload: { premium: true } });
  assert.equal(noAuth.statusCode, 401);
  const on = await app.inject({
    method: 'POST', url: `/v1/admin/users/${userId}/premium`, headers: { 'x-admin-token': ADMIN }, payload: { premium: true },
  });
  assert.equal(on.statusCode, 200);
  assert.equal((await app.inject({ url: '/v1/me', headers: auth() })).json().user.isPremium, true);
  const row = await db.query('select is_premium, premium_source from users where id = $1', [userId]);
  assert.deepEqual(row.rows[0], { is_premium: true, premium_source: 'manual' });
});

test('revenuecat webhook: auth, grant, and manual premium is not revoked', async () => {
  const ev = (type: string) => ({ event: { type, app_user_id: userId, entitlement_ids: ['premium'] } });
  assert.equal((await app.inject({ method: 'POST', url: '/v1/billing/revenuecat-webhook', payload: ev('EXPIRATION') })).statusCode, 401);
  // manual premium survives an expiration event
  await app.inject({ method: 'POST', url: '/v1/billing/revenuecat-webhook', headers: { authorization: RC }, payload: ev('EXPIRATION') });
  assert.equal((await app.inject({ url: '/v1/me', headers: auth() })).json().user.isPremium, true);
  // reset to free, then a purchase grants premium and a refund (CANCELLATION) revokes it
  await app.inject({ method: 'POST', url: `/v1/admin/users/${userId}/premium`, headers: { 'x-admin-token': ADMIN }, payload: { premium: false } });
  await app.inject({ method: 'POST', url: '/v1/billing/revenuecat-webhook', headers: { authorization: RC }, payload: ev('NON_RENEWING_PURCHASE') });
  assert.equal((await app.inject({ url: '/v1/me', headers: auth() })).json().user.isPremium, true);
  await app.inject({ method: 'POST', url: '/v1/billing/revenuecat-webhook', headers: { authorization: RC }, payload: ev('CANCELLATION') });
  assert.equal((await app.inject({ url: '/v1/me', headers: auth() })).json().user.isPremium, false);
});

test('delete account removes user and progress', async () => {
  const r = await app.inject({ method: 'DELETE', url: '/v1/me', headers: auth() });
  assert.equal(r.statusCode, 204);
  assert.equal((await app.inject({ url: '/v1/me', headers: auth() })).statusCode, 401);
  const left = await db.query('select count(*)::int as n from learned_words');
  assert.equal(left.rows[0].n, 0);
});
