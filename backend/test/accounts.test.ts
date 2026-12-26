import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPgliteDb, migrate, type Db } from '../src/db/index.js';
import { ensureTestPremiumUser, setPremium } from '../src/users.js';

let app: FastifyInstance;
let db: Db;
const config = (o = {}) => loadConfig({ jwtSecret: 'x'.repeat(40), adminToken: null, trustProxy: 0, ...o });
const PW = 'correct horse battery';

before(async () => {
  db = await createPgliteDb();
  await migrate(db);
  await db.exec(`insert into languages (code, name, native_name, learnable) values ('de', 'German', 'Deutsch', true);
    insert into words (language_code, lemma, pos, cefr_level, rank, definition) values ('de', 'Haus', 'noun', 'A1', 1, 'x'), ('de', 'Hund', 'noun', 'A1', 2, 'x');`);
});
// a fresh app per test: rate limits and the failed-login counter start at zero
beforeEach(async () => {
  await app?.close();
  app = await buildApp(db, config());
});
after(async () => {
  await app.close();
  await db.close();
});

const post = (url: string, payload: object, token?: string, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: `/v1${url}`, payload, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
const anonymous = async () => (await post('/auth/anonymous', {})).json() as { token: string; user: { id: string } };
const me = (token: string) => app.inject({ url: '/v1/me', headers: { authorization: `Bearer ${token}` } });
const learned = async (token: string) => (await app.inject({ url: '/v1/sync/learned', headers: { authorization: `Bearer ${token}` } })).json().items.length;
const learn = (token: string, wordId: number) =>
  post('/sync/learned', { items: [{ wordId, learnedAt: new Date().toISOString(), weekKey: '2026-W52' }] }, token);

test('sign up keeps the account id; the e-mail is unique in any letter case', async () => {
  const a = await anonymous();
  const r = await post('/auth/register', { email: '  Anna@Example.com ', password: PW }, a.token);
  assert.equal(r.statusCode, 201);
  assert.equal(r.json().user.id, a.user.id);
  assert.equal(r.json().user.email, 'anna@example.com');
  assert.equal((await me(a.token)).json().user.email, 'anna@example.com'); // the old token still works

  assert.deepEqual((await post('/auth/register', { email: 'new@example.com', password: PW }, a.token)).json(), { error: 'already_registered' });
  const b = await anonymous();
  const taken = await post('/auth/register', { email: 'ANNA@example.com', password: PW }, b.token);
  assert.equal(taken.statusCode, 409);
  assert.equal(taken.json().error, 'email_taken');
  assert.equal((await post('/auth/register', { email: 'x@example.com', password: PW })).statusCode, 401); // needs a token
});

test('two sign-ups with the same e-mail at the same moment: exactly one wins', async () => {
  const [a, b] = [await anonymous(), await anonymous()];
  const codes = (await Promise.all([a, b].map((x) => post('/auth/register', { email: 'race@example.com', password: PW }, x.token)))).map((r) => r.statusCode);
  assert.deepEqual(codes.sort(), [201, 409]);
});

test('bad e-mail and short / long passwords are refused', async () => {
  const a = await anonymous();
  for (const payload of [{ email: 'nope', password: PW }, { email: 'a@example.com', password: 'short' }, { email: 'a@example.com', password: 'x'.repeat(129) }, { email: { a: 1 }, password: PW }, {}]) {
    assert.equal((await post('/auth/register', payload, a.token)).statusCode, 400);
  }
  for (const payload of [{ email: 'nope', password: PW }, { email: 'a@example.com', password: '' }, { email: 'a@example.com', password: 'x'.repeat(129) }, {}]) {
    assert.equal((await post('/auth/login', payload)).statusCode, 400);
  }
});

test('login: right password works, wrong password and unknown e-mail look the same, nothing secret is returned', async () => {
  const ok = await post('/auth/login', { email: 'ANNA@example.com', password: PW });
  assert.equal(ok.statusCode, 200);
  assert.equal((await me(ok.json().token)).json().user.email, 'anna@example.com');
  assert.doesNotMatch(ok.body, /hash|scrypt/i);
  const wrong = await post('/auth/login', { email: 'anna@example.com', password: PW + '!' });
  const unknown = await post('/auth/login', { email: 'nobody@example.com', password: PW });
  assert.equal(wrong.statusCode, 401);
  assert.equal(unknown.statusCode, 401);
  assert.equal(wrong.body, unknown.body);
  const { rows } = await db.query('select password_hash from users where email = $1', ['anna@example.com']);
  assert.match(rows[0].password_hash, /^scrypt\$32768\$8\$3\$/);
  assert.ok(!rows[0].password_hash.includes(PW));
});

test('guessing: an e-mail is locked after 8 wrong passwords, also when they are sent at the same moment', async () => {
  const codes = (await Promise.all(Array.from({ length: 12 }, (_, i) => post('/auth/login', { email: 'anna@example.com', password: `wrong-guess-${i}` })))).map((r) => r.statusCode);
  assert.equal(codes.filter((c) => c === 401).length, 8);
  assert.equal(codes.filter((c) => c === 429).length, 4);
  assert.equal((await post('/auth/login', { email: 'anna@example.com', password: PW })).statusCode, 429); // even the right one has to wait
});

test('a faked X-Forwarded-For does not get around the login limit', async () => {
  let last = 0;
  for (let i = 0; i < 21; i++) {
    last = (await post('/auth/login', { email: 'bad', password: '' }, undefined, { 'x-forwarded-for': `10.0.0.${i}` })).statusCode;
  }
  assert.equal(last, 429);
});

test('behind one proxy the address added by that proxy counts, not the part the client made up', async () => {
  const behind = await buildApp(db, config({ trustProxy: 1 }));
  const login = (fake: string, real: string) =>
    behind.inject({ method: 'POST', url: '/v1/auth/login', payload: { email: 'bad', password: '' }, headers: { 'x-forwarded-for': `${fake}, ${real}` } });
  for (let i = 0; i < 20; i++) assert.equal((await login(`10.0.0.${i}`, '203.0.113.5')).statusCode, 400);
  assert.equal((await login('10.0.0.99', '203.0.113.5')).statusCode, 429);
  assert.equal((await login('10.0.0.99', '203.0.113.6')).statusCode, 400); // somebody else is not affected
  await behind.close();
});

test('login takes over the progress of the phone and removes its anonymous account', async () => {
  const words = (await db.query<{ id: number }>('select id from words order by id')).rows.map((w) => w.id);
  const anna = (await post('/auth/login', { email: 'anna@example.com', password: PW })).json().token;
  await learn(anna, words[0]!);
  const phone = await anonymous();
  await learn(phone.token, words[0]!);
  await learn(phone.token, words[1]!);
  // a wrong password must not merge anything
  await post('/auth/login', { email: 'anna@example.com', password: 'wrong-password' }, phone.token);
  assert.equal(await learned(phone.token), 2);
  const r = await post('/auth/login', { email: 'anna@example.com', password: PW }, phone.token);
  assert.equal(r.statusCode, 200);
  assert.equal(await learned(r.json().token), 2);
  assert.equal((await me(phone.token)).statusCode, 401);
});

test('premium and registered accounts are never swallowed by a login', async () => {
  const paid = await anonymous();
  await setPremium(db, paid.user.id, true, 'revenuecat');
  await post('/auth/login', { email: 'anna@example.com', password: PW }, paid.token);
  assert.equal((await me(paid.token)).json().user.isPremium, true);
  const bob = await anonymous();
  await post('/auth/register', { email: 'bob@example.com', password: PW }, bob.token);
  await post('/auth/login', { email: 'anna@example.com', password: PW }, bob.token);
  assert.equal((await me(bob.token)).json().user.email, 'bob@example.com');
});

test('the development test account is premium and follows the password in .env', async () => {
  const login = (password: string) => post('/auth/login', { email: 'test@example.com', password });
  await ensureTestPremiumUser(db, 'Test@example.com', PW);
  assert.equal((await login(PW)).json().user.isPremium, true);
  await ensureTestPremiumUser(db, 'test@example.com', 'another password');
  assert.equal((await login(PW)).statusCode, 401);
  assert.equal((await login('another password')).json().user.isPremium, true);
});

test('production refuses the example admin token', () => {
  const prod = { nodeEnv: 'production', databaseUrl: 'postgres://x', jwtSecret: 'x'.repeat(40) };
  assert.throws(() => loadConfig({ ...prod, adminToken: 'dev-admin-token-change-me' }), /ADMIN_TOKEN/);
  assert.equal(loadConfig({ ...prod, adminToken: null }).nodeEnv, 'production');
});
