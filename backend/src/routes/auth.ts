import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../password.js';
import { getUser, getUserByEmail, publicUser, type UserRow } from '../users.js';

const anonymousBody = z.object({ uiLang: z.string().min(2).max(10).optional() }).optional();
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const signUpBody = z.object({ email, password: z.string().min(8).max(128) });
const loginBody = z.object({ email, password: z.string().min(1).max(128) }); // the length rule is only for new passwords

const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60_000;
const LOCK_MAX_ENTRIES = 5000;

export const authRoutes: FastifyPluginAsync = async (app) => {
  const tokenFor = (user: UserRow) => app.jwt.sign({ sub: user.id }, { expiresIn: '3650d' });

  // Anonymous account: created on the first app start. The token is stored in the device secure storage.
  app.post(
    '/auth/anonymous',
    { config: { rateLimit: { max: 20, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const parsed = anonymousBody.safeParse(req.body ?? undefined);
      if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
      const uiLang = (parsed.data?.uiLang ?? 'en').toLowerCase().split(/[-_]/)[0]!;
      const { rows } = await app.db.query<UserRow>(
        `insert into users (ui_lang) values ($1) returning *`,
        [/^[a-z]{2,3}$/.test(uiLang) ? uiLang : 'en'],
      );
      const user = rows[0]!;
      return reply.code(201).send({ token: tokenFor(user), user: publicUser(user) });
    },
  );

  // Sign up: the phone's anonymous account gets an e-mail + password and keeps its id, progress and premium.
  app.post(
    '/auth/register',
    { preHandler: app.authenticate, config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (req, reply) => {
      const parsed = signUpBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
      const { email, password } = parsed.data;
      const me = await getUser(app.db, req.user.sub);
      if (me?.email) return reply.code(409).send({ error: 'already_registered' });
      if (await getUserByEmail(app.db, email)) return reply.code(409).send({ error: 'email_taken' });
      const hash = await hashPassword(password);
      let user: UserRow | undefined;
      try {
        const { rows } = await app.db.query<UserRow>(
          'update users set email = $2, password_hash = $3 where id = $1 and email is null returning *',
          [req.user.sub, email, hash],
        );
        user = rows[0];
      } catch (e: any) {
        if (e?.code === '23505') return reply.code(409).send({ error: 'email_taken' }); // two sign-ups at the same moment
        throw e;
      }
      if (!user) return reply.code(409).send({ error: 'already_registered' });
      return reply.code(201).send({ token: tokenFor(user), user: publicUser(user) });
    },
  );

  // Wrong passwords per e-mail (in memory): slows down guessing one account from many addresses.
  const failures = new Map<string, { count: number; until: number }>();
  const lockedOut = (email: string) => {
    const f = failures.get(email);
    if (f && f.until <= Date.now()) failures.delete(email);
    return (failures.get(email)?.count ?? 0) >= LOCK_AFTER;
  };
  // Counted BEFORE the slow password check, so many guesses sent at the same moment cannot slip through.
  const countAttempt = (email: string) => {
    const f = failures.get(email);
    if (f) {
      f.count++;
      return;
    }
    if (failures.size >= LOCK_MAX_ENTRIES) {
      for (const [k, v] of failures) if (v.until <= Date.now()) failures.delete(k);
      if (failures.size >= LOCK_MAX_ENTRIES) failures.delete(failures.keys().next().value!); // the oldest
    }
    failures.set(email, { count: 1, until: Date.now() + LOCK_MS });
  };

  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const parsed = loginBody.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
      const { email, password } = parsed.data;
      if (lockedOut(email)) return reply.code(429).send({ error: 'too_many_attempts' });
      countAttempt(email);
      const user = await getUserByEmail(app.db, email);
      // the same answer for an unknown e-mail and a wrong password
      if (!(await verifyPassword(password, user?.password_hash ?? null)) || !user) {
        return reply.code(401).send({ error: 'invalid_login' });
      }
      failures.delete(email);
      await mergeAnonymous(req, user.id);
      return { token: tokenFor(user), user: publicUser(user) };
    },
  );

  /** The phone's anonymous account (its token comes with the login) hands its progress over and disappears. */
  async function mergeAnonymous(req: { headers: { authorization?: string }; jwtVerify: () => Promise<unknown>; user: { sub: string } }, userId: string) {
    if (!req.headers.authorization) return;
    try {
      await req.jwtVerify();
    } catch {
      return;
    }
    const from = req.user.sub;
    if (from === userId) return;
    await app.db.tx(async (t) => {
      const { rows } = await t.query('select 1 from users where id = $1 and email is null and not is_premium for update', [from]);
      if (!rows.length) return; // never touch a registered or premium account
      await t.query(
        `insert into learned_words (user_id, word_id, learned_at, week_key)
         select $2::uuid, word_id, learned_at, week_key from learned_words where user_id = $1
         on conflict (user_id, word_id) do nothing`,
        [from, userId],
      );
      await t.query('delete from users where id = $1', [from]);
    });
  }
};
