import type { Db } from './db/index.js';
import { hashPassword, verifyPassword } from './password.js';

export interface UserRow {
  id: string;
  email: string | null;
  password_hash: string | null; // never part of publicUser()
  is_premium: boolean;
  premium_source: string | null;
  premium_updated_at: Date | null;
  ui_lang: string;
  learning_lang: string;
  start_level: string;
  daily_goal: number;
  created_at: Date;
}

export function publicUser(u: UserRow) {
  return {
    id: u.id,
    email: u.email,
    isPremium: u.is_premium,
    uiLang: u.ui_lang,
    learningLang: u.learning_lang,
    startLevel: u.start_level,
    dailyGoal: u.daily_goal,
    createdAt: u.created_at,
  };
}

export async function getUser(db: Db, id: string): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>('select * from users where id = $1', [id]);
  return rows[0] ?? null;
}

/** `email` must already be trimmed and lower-case. */
export async function getUserByEmail(db: Db, email: string): Promise<UserRow | null> {
  const { rows } = await db.query<UserRow>('select * from users where email = $1', [email]);
  return rows[0] ?? null;
}

/** Development only: a ready-made premium login (TEST_PREMIUM_EMAIL / TEST_PREMIUM_PASSWORD in .env) to test the app without ads. */
export async function ensureTestPremiumUser(db: Db, rawEmail: string, password: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const existing = await getUserByEmail(db, email);
  if (existing?.is_premium && (await verifyPassword(password, existing.password_hash))) return;
  await db.query(
    `insert into users (email, password_hash, is_premium, premium_source, premium_updated_at) values ($1, $2, true, 'manual', now())
     on conflict (email) do update set password_hash = excluded.password_hash, is_premium = true, premium_source = 'manual', premium_updated_at = now()`,
    [email, await hashPassword(password)],
  );
}

export async function setPremium(db: Db, userId: string, premium: boolean, source: 'revenuecat' | 'manual'): Promise<void> {
  await db.query(
    `update users set is_premium = $2, premium_source = case when $2 then $3 else null end, premium_updated_at = now() where id = $1`,
    [userId, premium, source],
  );
}

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
