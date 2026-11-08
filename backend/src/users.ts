import type { Db } from './db/index.js';

export interface UserRow {
  id: string;
  email: string | null;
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

export async function setPremium(db: Db, userId: string, premium: boolean, source: 'revenuecat' | 'manual'): Promise<void> {
  await db.query(
    `update users set is_premium = $2, premium_source = case when $2 then $3 else null end, premium_updated_at = now() where id = $1`,
    [userId, premium, source],
  );
}

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
