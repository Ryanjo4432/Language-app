import { api } from './api';
import { LEVELS } from './config';
import { getDb, kvGet, kvSet } from './db';

export interface Sentence {
  level: string;
  text: string;
  translation: string;
}
export interface Word {
  id: number;
  level: string;
  rank: number;
  lemma: string;
  article: string | null;
  pos: string;
  definition: string; // explanation in the language being learned
  translation: string; // in the user's primary language
  definitionUi: string; // explanation in the user's primary language
  sentences: Sentence[];
  imageUri?: string | null; // only for the user's own cards
}

export const displayWord = (w: Pick<Word, 'article' | 'lemma'>) => (w.article ? `${w.article} ${w.lemma}` : w.lemma);

export function rowToWord(r: any): Word {
  return {
    id: r.id,
    level: r.level,
    rank: r.rank,
    lemma: r.lemma,
    article: r.article,
    pos: r.pos,
    definition: r.definition,
    translation: r.translation,
    definitionUi: r.definition_ui,
    sentences: JSON.parse(r.sentences),
  };
}

export interface InstalledPack {
  language: string;
  known: string;
  version: string;
  name: string;
  nativeName: string;
}

export async function getInstalledPack(): Promise<InstalledPack | null> {
  const raw = await kvGet('pack');
  return raw ? (JSON.parse(raw) as InstalledPack) : null;
}

/**
 * Downloads the language pack (ONE file with the whole course: all levels, all words, all example sentences) and swaps it
 * into the local database in one transaction. The old course stays usable if anything fails.
 * Afterwards lessons, weeks and games never need the network.
 */
export async function installPack(language: string, known: string): Promise<InstalledPack> {
  const pack = await api.downloadPack(language, known);
  if (!pack?.words?.length) throw new Error('empty pack');
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM words');
    await db.runAsync('DELETE FROM word_forms');
    for (const w of pack.words) {
      await db.runAsync(
        `INSERT INTO words (id, level, level_idx, rank, lemma, article, pos, definition, translation, definition_ui, sentences)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        w.id,
        w.level,
        LEVELS.indexOf(w.level as (typeof LEVELS)[number]),
        w.rank,
        w.lemma,
        w.article,
        w.pos,
        w.definition,
        w.translation,
        w.definitionUi,
        JSON.stringify(w.sentences),
      );
      for (const form of new Set([w.lemma.toLowerCase(), ...(w.forms ?? [])])) {
        await db.runAsync('INSERT OR IGNORE INTO word_forms (form, word_id) VALUES (?, ?)', form, w.id);
      }
    }
    await db.runAsync('DELETE FROM session'); // today's list belonged to the previous pack
  });
  const info: InstalledPack = { language, known, version: pack.version, name: pack.name, nativeName: pack.nativeName };
  await kvSet('pack', JSON.stringify(info));
  return info;
}

/** On app start: is there a newer version of the installed pack on the server? (cheap: one small request) */
export async function packUpdateAvailable(installed: InstalledPack): Promise<boolean> {
  const packs = await api.packs(installed.known);
  const p = packs.find((x) => x.language === installed.language);
  return !!p && p.version !== installed.version;
}

export async function countWords(): Promise<number> {
  const db = await getDb();
  return (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM words'))?.n ?? 0;
}
