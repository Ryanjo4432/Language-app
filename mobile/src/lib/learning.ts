import { api } from './api';
import { LEVELS } from './config';
import { Word, rowToWord } from './content';
import { getDb } from './db';
import { isoWeekKey, todayKey } from './time';

export interface TodaySession {
  words: Word[];
  index: number;
  completed: boolean;
}

async function wordsByIds(ids: number[]): Promise<Word[]> {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.getAllAsync<any>(`SELECT * FROM words WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
  const map = new Map(rows.map((r) => [r.id, rowToWord(r)]));
  return ids.map((id) => map.get(id)).filter((w): w is Word => !!w);
}

/** Today's word list. Built once per day from the next unlearned words (starting at the user's level). */
export async function getTodaySession(goal: number, startLevel: string): Promise<TodaySession> {
  const db = await getDb();
  const day = todayKey();
  const existing = await db.getFirstAsync<{ word_ids: string; idx: number; completed: number }>('SELECT * FROM session WHERE day = ?', day);
  if (existing) {
    return { words: await wordsByIds(JSON.parse(existing.word_ids)), index: existing.idx, completed: !!existing.completed };
  }
  // yesterday's unfinished lists are dropped; their words were never marked learned
  await db.runAsync('DELETE FROM session WHERE day <> ?', day);
  const startIdx = Math.max(0, LEVELS.indexOf(startLevel as (typeof LEVELS)[number]));
  const rows = await db.getAllAsync<any>(
    `SELECT * FROM words WHERE level_idx >= ? AND id NOT IN (SELECT word_id FROM learned) ORDER BY level_idx, rank LIMIT ?`,
    startIdx,
    goal,
  );
  const words = rows.map(rowToWord);
  if (words.length) {
    await db.runAsync('INSERT INTO session (day, word_ids, idx, completed) VALUES (?,?,0,0)', day, JSON.stringify(words.map((w) => w.id)));
  }
  return { words, index: 0, completed: false };
}

/** "Continue with more words": replaces today's finished list with the next unlearned words. Can be repeated without limit. */
export async function startExtraSession(goal: number, startLevel: string): Promise<TodaySession> {
  const db = await getDb();
  await db.runAsync('DELETE FROM session WHERE day = ? AND completed = 1', todayKey()); // an unfinished list is kept
  return getTodaySession(goal, startLevel);
}

export async function saveSessionIndex(index: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE session SET idx = ? WHERE day = ?', index, todayKey());
}

/** After the last word: the words join this week's collection. */
export async function completeSession(words: Word[]): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const week = isoWeekKey(now);
  await db.withTransactionAsync(async () => {
    for (const w of words) {
      await db.runAsync('INSERT OR IGNORE INTO learned (word_id, learned_at, week_key, synced) VALUES (?,?,?,0)', w.id, now.toISOString(), week);
    }
    await db.runAsync('UPDATE session SET completed = 1, idx = ? WHERE day = ?', words.length, todayKey());
  });
  void syncLearned();
}

/** Best-effort backup of progress to the server (500 words per request). */
export async function syncLearned(): Promise<void> {
  try {
    const db = await getDb();
    for (;;) {
      const rows = await db.getAllAsync<{ word_id: number; learned_at: string; week_key: string }>(
        'SELECT word_id, learned_at, week_key FROM learned WHERE synced = 0 LIMIT 500',
      );
      if (!rows.length) return;
      await api.pushLearned(rows.map((r) => ({ wordId: r.word_id, learnedAt: r.learned_at, weekKey: r.week_key })));
      await db.runAsync(`UPDATE learned SET synced = 1 WHERE word_id IN (${rows.map(() => '?').join(',')})`, ...rows.map((r) => r.word_id));
    }
  } catch {
    /* offline: will retry next time */
  }
}

async function pullProgress(): Promise<void> {
  const items = await api.pullLearned();
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const i of items) {
      await db.runAsync('INSERT OR IGNORE INTO learned (word_id, learned_at, week_key, synced) VALUES (?,?,?,1)', i.wordId, i.learnedAt, i.weekKey);
    }
  });
}

/** After signing in or out: the phone and the account that is active now both get everything the other one has. */
export async function shareProgressWithAccount(): Promise<void> {
  try {
    const db = await getDb();
    await db.runAsync('UPDATE learned SET synced = 0');
    await pullProgress();
  } catch {
    /* offline: the upload below is retried at the next start */
  }
  await syncLearned();
}

/** After a reinstall: bring the progress back from the server (only when the device has none). */
export async function restoreProgressIfEmpty(): Promise<void> {
  try {
    const db = await getDb();
    const n = (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM learned'))?.n ?? 0;
    if (n > 0) return;
    await pullProgress();
  } catch {
    /* ignore */
  }
}

export interface WeekSummary {
  weekKey: string;
  count: number;
}

export async function getWeeks(): Promise<WeekSummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ week_key: string; c: number }>(
    // only words that still exist in the local content
    `SELECT l.week_key, COUNT(*) AS c FROM learned l JOIN words w ON w.id = l.word_id GROUP BY l.week_key ORDER BY l.week_key DESC`,
  );
  return rows.map((r) => ({ weekKey: r.week_key, count: r.c }));
}

export async function getWeekWords(weekKey: string): Promise<Word[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>(
    `SELECT w.* FROM learned l JOIN words w ON w.id = l.word_id WHERE l.week_key = ? ORDER BY l.learned_at, w.rank`,
    weekKey,
  );
  return rows.map(rowToWord);
}

export async function getAllLearnedWords(): Promise<Word[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<any>('SELECT w.* FROM learned l JOIN words w ON w.id = l.word_id ORDER BY l.learned_at DESC');
  return rows.map(rowToWord);
}

/** word id -> all lower-case forms of that word ("haus", "häuser" ...), for every learned word. */
export async function getLearnedForms(): Promise<Map<number, Set<string>>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ word_id: number; form: string }>(
    'SELECT f.word_id, f.form FROM word_forms f WHERE f.word_id IN (SELECT word_id FROM learned)',
  );
  const out = new Map<number, Set<string>>();
  for (const r of rows) {
    const set = out.get(r.word_id);
    if (set) set.add(r.form);
    else out.set(r.word_id, new Set([r.form]));
  }
  return out;
}

export async function getDistractors(word: Word, count: number, exclude: number[]): Promise<Word[]> {
  const db = await getDb();
  const ex = [word.id, ...exclude];
  const ph = ex.map(() => '?').join(',');
  const same = await db.getAllAsync<any>(`SELECT * FROM words WHERE pos = ? AND id NOT IN (${ph}) ORDER BY RANDOM() LIMIT ?`, word.pos, ...ex, count);
  const out = same.map(rowToWord);
  if (out.length < count) {
    const ex2 = [...ex, ...out.map((w) => w.id)];
    const more = await db.getAllAsync<any>(
      `SELECT * FROM words WHERE id NOT IN (${ex2.map(() => '?').join(',')}) ORDER BY RANDOM() LIMIT ?`,
      ...ex2,
      count - out.length,
    );
    out.push(...more.map(rowToWord));
  }
  return out;
}

export interface Stats {
  total: number;
  today: number; // words learned today
  streak: number; // consecutive days with finished lessons (today may still be open)
  week: { label: string; done: boolean; today: boolean }[]; // Monday .. Sunday of the current week
}

export async function getStats(): Promise<Stats> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ learned_at: string }>('SELECT l.learned_at FROM learned l JOIN words w ON w.id = l.word_id');
  const dayOf = rows.map((r) => todayKey(new Date(r.learned_at)));
  const days = new Set(dayOf);
  const now = new Date();
  const keyBack = (n: number) => todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  let streak = 0;
  for (let i = days.has(keyBack(0)) ? 0 : 1; days.has(keyBack(i)); i++) streak++;
  const sinceMonday = (now.getDay() + 6) % 7;
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const week = labels.map((label, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - sinceMonday + i);
    return { label, done: days.has(todayKey(d)), today: i === sinceMonday };
  });
  const today = keyBack(0);
  return { total: rows.length, today: dayOf.filter((d) => d === today).length, streak, week };
}

export interface LevelStat {
  level: string;
  total: number;
  learned: number;
}

export interface LevelProgress {
  levels: LevelStat[]; // levels that have words, easy -> hard
  current: LevelStat | null; // first level (from the user's start level) that is not finished yet
  next: string | null; // the CEFR level after `current`, e.g. A1 -> A2
  allDone: boolean;
}

/** How close the learner is to finishing the current level (A1 -> A2, then A2 -> B1 ...). */
export async function getLevelProgress(startLevel: string): Promise<LevelProgress> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ level: string; total: number; learned: number }>(
    `SELECT w.level AS level, COUNT(*) AS total, COUNT(l.word_id) AS learned
       FROM words w LEFT JOIN learned l ON l.word_id = w.id GROUP BY w.level`,
  );
  const order = LEVELS as readonly string[];
  const levels = rows.filter((r) => r.total > 0).sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  const startIdx = Math.max(0, order.indexOf(startLevel));
  const candidates = levels.filter((l) => order.indexOf(l.level) >= startIdx);
  const current = candidates.find((l) => l.learned < l.total) ?? null;
  return {
    levels,
    current,
    next: current ? (order[order.indexOf(current.level) + 1] ?? null) : null,
    allDone: !current && candidates.length > 0,
  };
}
