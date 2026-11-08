import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('lexi.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS words (
          id INTEGER PRIMARY KEY NOT NULL,
          level TEXT NOT NULL,
          level_idx INTEGER NOT NULL,
          rank INTEGER NOT NULL,
          lemma TEXT NOT NULL,
          article TEXT,
          pos TEXT NOT NULL,
          definition TEXT NOT NULL,
          translation TEXT NOT NULL,
          definition_ui TEXT NOT NULL,
          sentences TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS words_order ON words (level_idx, rank);
        CREATE TABLE IF NOT EXISTS word_forms (
          form TEXT NOT NULL,
          word_id INTEGER NOT NULL,
          PRIMARY KEY (form, word_id)
        );
        CREATE TABLE IF NOT EXISTS custom_cards (
          id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
          word TEXT NOT NULL,
          meaning TEXT NOT NULL,
          example TEXT NOT NULL DEFAULT '',
          image_uri TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS learned (
          word_id INTEGER PRIMARY KEY NOT NULL,
          learned_at TEXT NOT NULL,
          week_key TEXT NOT NULL,
          synced INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS learned_week ON learned (week_key);
        CREATE TABLE IF NOT EXISTS session (
          day TEXT PRIMARY KEY NOT NULL,
          word_ids TEXT NOT NULL,
          idx INTEGER NOT NULL DEFAULT 0,
          completed INTEGER NOT NULL DEFAULT 0
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function kvGet(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
}

export async function kvDelete(key: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM kv WHERE key = ?', key);
}

/** Wipes everything stored on the device (used by "Delete account"). */
export async function wipeLocalData(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM kv; DELETE FROM learned; DELETE FROM session; DELETE FROM words; DELETE FROM word_forms; DELETE FROM custom_cards;');
}
