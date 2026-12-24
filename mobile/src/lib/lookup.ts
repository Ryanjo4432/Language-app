// Pure helpers for the word lookup in the word card (no React / native imports, so they can be unit-tested with node).
import { Token, normalizeForm } from './srt';

// ---- picking the right entry when several words share a form ("Essen" the noun vs "essen" the verb)

export interface Candidate {
  lemma: string;
  pos: string;
  level_idx: number;
  rank: number;
}

/**
 * Which part of speech a tapped token most likely is: capitalised and not the first word of the sentence -> a noun;
 * lower case -> not a noun; capitalised first word (or position unknown) -> no preference.
 */
export function nounPreference(token: string, firstInSentence?: boolean): 'noun' | 'other' | null {
  const ch = token.replace(/^[-'’]+/, '').charAt(0);
  if (!ch || ch.toLowerCase() === ch.toUpperCase()) return null; // no letter case (digits, scripts without case)
  if (ch === ch.toLowerCase()) return 'other';
  return firstInSentence === false ? 'noun' : null;
}

/** Best entry for a token: exact lemma match first, then the expected part of speech, then easiest level, then rank. */
export function pickBest<C extends Candidate>(candidates: C[], token: string, prefer: 'noun' | 'other' | null): C | null {
  const form = normalizeForm(token);
  const score = (c: C) => [
    c.lemma.toLowerCase() === form ? 0 : 1,
    prefer === 'noun' ? (c.pos === 'noun' ? 0 : 1) : prefer === 'other' ? (c.pos === 'noun' ? 1 : 0) : 0,
    c.level_idx,
    c.rank,
  ];
  const less = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
    return false;
  };
  let best: C | null = null;
  let bestScore: number[] = [];
  for (const c of candidates) {
    const s = score(c);
    if (!best || less(s, bestScore)) {
      best = c;
      bestScore = s;
    }
  }
  return best;
}

/** For every word token: is it the first word of its sentence? (start of the text, or after . ! ? …) */
export function sentenceStarts(tokens: Token[]): boolean[] {
  let start = true;
  return tokens.map((t) => {
    if (!t.word) {
      if (/[.!?…]/.test(t.text)) start = true;
      return false;
    }
    const first = start;
    start = false;
    return first;
  });
}

// ---- German compounds ("Hausaufgabe" -> Haus + Aufgabe, "Arbeitszimmer" -> Arbeit + s + Zimmer)

export interface CompoundSplit {
  first: string;
  link: string; // linking letters between the parts: '', 's', 'es', 'n', 'en'
  second: string;
}

const LINKS = ['', 's', 'es', 'n', 'en'];
const MIN_PART = 3;

/**
 * Every way to split a (lower-case) word into two parts of at least 3 letters, with an optional linking s / es / n / en
 * between them. Ordered by preference: the longest second part first (in German the last part carries the meaning),
 * then without linking letters before with them. A hyphenated word is only split at its hyphen.
 */
export function compoundSplits(token: string): CompoundSplit[] {
  const form = normalizeForm(token).normalize('NFC');
  const hyphen = form.lastIndexOf('-');
  if (hyphen >= 0) {
    const first = form.slice(0, hyphen);
    const second = form.slice(hyphen + 1);
    return [...first].length >= MIN_PART && [...second].length >= MIN_PART ? [{ first, link: '', second }] : [];
  }
  const letters = [...form]; // code points, so umlauts / ß count as one letter
  const out: CompoundSplit[] = [];
  for (let cut = MIN_PART; cut <= letters.length - MIN_PART; cut++) {
    const second = letters.slice(cut).join('');
    const before = letters.slice(0, cut).join('');
    for (const link of LINKS) {
      if (!before.endsWith(link)) continue;
      const first = before.slice(0, before.length - link.length);
      if ([...first].length >= MIN_PART) out.push({ first, link, second });
    }
  }
  return out;
}

/** All distinct forms that `compoundSplits` may need, for ONE database query. */
export function compoundForms(splits: CompoundSplit[]): string[] {
  return [...new Set(splits.flatMap((s) => [s.first, s.second]))];
}

/** First split (in preference order) whose two parts are both known. */
export function firstKnownSplit(splits: CompoundSplit[], known: (form: string) => boolean): CompoundSplit | null {
  return splits.find((s) => known(s.first) && known(s.second)) ?? null;
}

// ---- the lookup stack (one Modal, one stack, unlimited depth)

export type LookupEntry<W extends { id: number; lemma: string }> =
  | { kind: 'word'; token: string; word: W }
  | { kind: 'compound'; token: string; parts: [W, W] }
  | { kind: 'missing'; token: string };

/** Identity of a card: the same word reached through different forms ("Haus", "Häuser") is the same card. */
export function entryKey(e: LookupEntry<{ id: number; lemma: string }>): string {
  return e.kind === 'word' ? `w:${e.word.id}` : `${e.kind}:${normalizeForm(e.token)}`;
}

/** The card on top: the last pushed entry, or the user's own card when the lookup is closed. */
export function topEntry<W extends { id: number; lemma: string }>(stack: LookupEntry<W>[], base: LookupEntry<W>): LookupEntry<W> {
  return stack[stack.length - 1] ?? base;
}

/** Cheap check before any database work: was the word of the card on top tapped? */
export function topMatchesToken<W extends { id: number; lemma: string }>(stack: LookupEntry<W>[], base: LookupEntry<W>, token: string): boolean {
  const top = topEntry(stack, base);
  const form = normalizeForm(token);
  return normalizeForm(top.token) === form || (top.kind === 'word' && top.word.lemma.toLowerCase() === form);
}

/** Pushes a card; tapping the word whose card is already on top changes nothing (same array is returned). */
export function pushEntry<W extends { id: number; lemma: string }>(stack: LookupEntry<W>[], base: LookupEntry<W>, entry: LookupEntry<W>): LookupEntry<W>[] {
  return entryKey(topEntry(stack, base)) === entryKey(entry) ? stack : [...stack, entry];
}

/** One step back ("Previous word"). */
export function popEntry<W extends { id: number; lemma: string }>(stack: LookupEntry<W>[]): LookupEntry<W>[] {
  return stack.slice(0, -1);
}
