// Pure helpers for the flash cards (no React / native imports, so they can be unit-tested with node).
import type { Word } from './content';
import { normalizeForm, tokenize } from './srt';

export type DeckType = 'words' | 'sentences';

/** One flash card. `sentence` is only set for sentence cards. */
export interface DeckCard {
  word: Word;
  sentence?: { masked: string; full: string; translation: string; level: string };
}

export const shuffle = <A,>(a: A[]): A[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
};

/** The sentence with the word (in any of its forms, whole words only) replaced by a gap; null when it does not occur. */
export function maskSentence(text: string, forms: ReadonlySet<string>): string | null {
  let hit = false;
  const out = tokenize(text).map((tk) => {
    if (!tk.word || !forms.has(normalizeForm(tk.text))) return tk.text;
    hit = true;
    return '_____';
  });
  return hit ? out.join('') : null;
}

/**
 * The cards for a choice. Level: for word cards the level of the word, for sentence cards the level of the example
 * sentence (every word has one per level, so C2 sentences make even easy words hard). '' = every level.
 */
export function buildDeck(words: Word[], type: DeckType, level: string, formsOf: (w: Word) => ReadonlySet<string>): DeckCard[] {
  if (type === 'words') return words.filter((w) => !level || w.level === level).map((word) => ({ word }));
  return words.flatMap((word) => {
    const forms = formsOf(word);
    const usable = word.sentences.flatMap((s) => {
      if (level && s.level !== level) return [];
      const masked = maskSentence(s.text, forms);
      return masked ? [{ masked, full: s.text, translation: s.translation, level: s.level }] : [];
    });
    return usable.length ? [{ word, sentence: usable[Math.floor(Math.random() * usable.length)]! }] : [];
  });
}
