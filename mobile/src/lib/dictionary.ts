import { Word, rowToWord } from './content';
import { getDb } from './db';
import { normalizeForm } from './srt';

/** Finds the course entry for a word as it appears in a subtitle ("Häuser" -> das Haus). Works offline. */
export async function findWordByForm(token: string): Promise<Word | null> {
  const form = normalizeForm(token);
  if (!form) return null;
  const db = await getDb();
  const row = await db.getFirstAsync<any>(
    `SELECT w.* FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form = ? ORDER BY w.level_idx, w.rank LIMIT 1`,
    form,
  );
  return row ? rowToWord(row) : null;
}

/** Which of these (normalised) forms exist in the course? Used to colour the tappable words. */
export async function knownForms(forms: string[]): Promise<Set<string>> {
  const unique = [...new Set(forms.filter(Boolean))];
  if (!unique.length) return new Set();
  const db = await getDb();
  const rows = await db.getAllAsync<{ form: string }>(
    `SELECT DISTINCT form FROM word_forms WHERE form IN (${unique.map(() => '?').join(',')})`,
    ...unique,
  );
  return new Set(rows.map((r) => r.form));
}
