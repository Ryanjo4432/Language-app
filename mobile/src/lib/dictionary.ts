import { Word, rowToWord } from './content';
import { getDb } from './db';
import { LookupEntry, compoundForms, compoundSplits, firstKnownSplit, nounPreference, pickBest } from './lookup';
import { normalizeForm } from './srt';

/**
 * Finds the course entry for a word as it appears in a subtitle or sentence ("Häuser" -> das Haus). Works offline.
 * When several entries share the form: exact lemma first, then a noun for a capitalised word that does not start the
 * sentence (`firstInSentence === false`) and a non-noun for a lower-case word, then level and rank.
 * Without `firstInSentence` (position unknown, e.g. a subtitle) a capitalised word gets no noun preference.
 */
export async function findWordByForm(token: string, firstInSentence?: boolean): Promise<Word | null> {
  const form = normalizeForm(token);
  if (!form) return null;
  const db = await getDb();
  const rows = await db.getAllAsync<any>(
    `SELECT w.* FROM word_forms f JOIN words w ON w.id = f.word_id WHERE f.form = ? ORDER BY w.level_idx, w.rank LIMIT 20`,
    form,
  );
  const best = pickBest(rows, token, nounPreference(token, firstInSentence));
  return best ? rowToWord(best) : null;
}

/** Splits an unknown word into two known words ("Küchentisch" -> Küche + Tisch) with ONE query. */
export async function findCompound(token: string, firstInSentence?: boolean): Promise<[Word, Word] | null> {
  const splits = compoundSplits(token);
  const forms = compoundForms(splits).slice(0, 900); // stay below SQLite's bound-parameter limit
  if (!forms.length) return null;
  const db = await getDb();
  const rows = await db.getAllAsync<any>(
    `SELECT f.form AS lookup_form, w.* FROM word_forms f JOIN words w ON w.id = f.word_id
     WHERE f.form IN (${forms.map(() => '?').join(',')}) ORDER BY w.level_idx, w.rank`,
    ...forms,
  );
  const byForm = new Map<string, any[]>();
  for (const r of rows) byForm.set(r.lookup_form, [...(byForm.get(r.lookup_form) ?? []), r]);
  const split = firstKnownSplit(splits, (f) => byForm.has(f));
  if (!split) return null;
  // the first part can be anything (Groß-stadt, Wasch-maschine); the last part decides the word class of the compound
  const first = pickBest(byForm.get(split.first)!, split.first, null)!;
  const second = pickBest(byForm.get(split.second)!, split.second, nounPreference(token, firstInSentence))!;
  return [rowToWord(first), rowToWord(second)];
}

/** What the lookup shows for a tapped word: its card, the two parts of a compound, or "not in the course yet". */
export async function lookupToken(token: string, firstInSentence?: boolean): Promise<LookupEntry<Word>> {
  const word = await findWordByForm(token, firstInSentence);
  if (word) return { kind: 'word', token, word };
  const parts = await findCompound(token, firstInSentence);
  return parts ? { kind: 'compound', token, parts } : { kind: 'missing', token };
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
