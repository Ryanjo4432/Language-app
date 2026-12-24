import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LookupEntry, compoundForms, compoundSplits, entryKey, firstKnownSplit, nounPreference, pickBest, popEntry, pushEntry, sentenceStarts, topMatchesToken,
} from '../src/lib/lookup';
import { tokenize } from '../src/lib/srt';

const essenNoun = { lemma: 'Essen', pos: 'noun', level_idx: 1, rank: 300 };
const essenVerb = { lemma: 'essen', pos: 'verb', level_idx: 0, rank: 20 };
const esse = { lemma: 'Esse', pos: 'noun', level_idx: 0, rank: 5 };

test('nounPreference: capitalised mid-sentence = noun, lower case = not a noun, first word / unknown = no preference', () => {
  assert.equal(nounPreference('Essen', false), 'noun');
  assert.equal(nounPreference('essen', false), 'other');
  assert.equal(nounPreference('essen', true), 'other');
  assert.equal(nounPreference('Essen', true), null);
  assert.equal(nounPreference('Essen'), null);
  assert.equal(nounPreference('Übung', false), 'noun');
  assert.equal(nounPreference('über', false), 'other');
});

test('pickBest: exact lemma, then word class, then level and rank', () => {
  assert.equal(pickBest([essenVerb, essenNoun], 'Essen', 'noun'), essenNoun);
  assert.equal(pickBest([essenNoun, essenVerb], 'essen', 'other'), essenVerb);
  assert.equal(pickBest([essenNoun, essenVerb], 'Essen', null), essenVerb); // same lemma, easier level wins
  // an exact lemma match beats a better level ("esse" is a form of essen, but also the lemma Esse)
  assert.equal(pickBest([essenVerb, esse], 'esse', 'other'), esse);
  const a = { lemma: 'Bank', pos: 'noun', level_idx: 0, rank: 50 };
  const b = { lemma: 'Bank', pos: 'noun', level_idx: 0, rank: 10 };
  assert.equal(pickBest([a, b], 'Bank', 'noun'), b);
  assert.equal(pickBest([], 'x', null), null);
});

test('sentenceStarts marks the first word of every sentence', () => {
  const tokens = tokenize('Das Essen ist gut. „Essen" wir? Ja: Essen!');
  const words = tokens.map((t, i) => [t, sentenceStarts(tokens)[i]] as const).filter(([t]) => t.word);
  assert.deepEqual(words.map(([t, s]) => `${t.text}:${s ? 1 : 0}`), ['Das:1', 'Essen:0', 'ist:0', 'gut:0', 'Essen:1', 'wir:0', 'Ja:1', 'Essen:0']);
});

test('compoundSplits: parts of 3+ letters, linking letters, longest second part first', () => {
  const s = compoundSplits('Arbeitszimmer');
  assert.ok(s.every((x) => [...x.first].length >= 3 && [...x.second].length >= 3));
  assert.ok(s.every((x) => ['', 's', 'es', 'n', 'en'].includes(x.link)));
  assert.ok(s.every((x) => x.first + x.link + x.second === 'arbeitszimmer'));
  for (let i = 1; i < s.length; i++) assert.ok(s[i - 1]!.second.length >= s[i]!.second.length, 'ordered by second part');
  assert.deepEqual(s[0], { first: 'arb', link: '', second: 'eitszimmer' });
  assert.ok(s.some((x) => x.first === 'arbeit' && x.link === 's' && x.second === 'zimmer'));
  assert.ok(s.some((x) => x.first === 'arbeits' && x.link === '' && x.second === 'zimmer'));
  assert.deepEqual(compoundSplits('Haus'), []); // too short for two parts
  assert.deepEqual(compoundSplits('Hausboot').map((x) => `${x.first}|${x.link}|${x.second}`), ['hau||sboot', 'haus||boot', 'hau|s|boot', 'hausb||oot']);
});

test('compoundSplits counts umlauts and ß as one letter and handles linking n / en / es', () => {
  const kueche = compoundSplits('Küchentisch');
  assert.ok(kueche.some((x) => x.first === 'küche' && x.link === 'n' && x.second === 'tisch'));
  assert.ok(kueche.some((x) => x.first === 'küchen' && x.link === '' && x.second === 'tisch'));
  assert.ok(kueche.some((x) => x.first === 'küch' && x.link === 'en' && x.second === 'tisch'));
  // "Fuß" (3 letters with ß) is long enough to be a part
  assert.ok(compoundSplits('Fußball').some((x) => x.first === 'fuß' && x.second === 'ball'));
  assert.ok(compoundSplits('Größe').length === 0); // 5 letters can't make two parts of 3
  assert.ok(compoundSplits('Tageslicht').some((x) => x.first === 'tag' && x.link === 'es' && x.second === 'licht'));
  // decomposed umlauts (NFD) are normalised first
  assert.ok(compoundSplits('Ba\u0308renhunger').some((x) => x.first === 'bär' && x.link === 'en' && x.second === 'hunger'));
  // hyphenated words are only split at the hyphen
  assert.deepEqual(compoundSplits('Auto-Werkstatt'), [{ first: 'auto', link: '', second: 'werkstatt' }]);
});

test('firstKnownSplit picks the preferred split with two known parts; compoundForms is deduplicated', () => {
  const known = new Set(['arbeit', 'zimmer', 'arbeitszimmer2', 'eitszimmer']);
  const s = compoundSplits('Arbeitszimmer');
  assert.deepEqual(firstKnownSplit(s, (f) => known.has(f)), { first: 'arbeit', link: 's', second: 'zimmer' });
  assert.equal(firstKnownSplit(s, () => false), null);
  // both splits are known: the one with the longer second part wins
  const both = new Set(['haus', 'aufgabe', 'hausauf', 'gabe']);
  assert.deepEqual(firstKnownSplit(compoundSplits('Hausaufgabe'), (f) => both.has(f)), { first: 'haus', link: '', second: 'aufgabe' });
  const forms = compoundForms(s);
  assert.equal(new Set(forms).size, forms.length);
  assert.ok(forms.includes('arbeit') && forms.includes('zimmer'));
});

type W = { id: number; lemma: string };
const haus: LookupEntry<W> = { kind: 'word', token: 'Haus', word: { id: 1, lemma: 'Haus' } };
const tisch: LookupEntry<W> = { kind: 'word', token: 'Tische', word: { id: 2, lemma: 'Tisch' } };
const missing: LookupEntry<W> = { kind: 'missing', token: 'Quatschwort' };

test('lookup stack: push, ignore the card on top, unlimited depth, one step back', () => {
  let stack: LookupEntry<W>[] = [];
  // the user's own card (base) is "Haus": tapping Haus (any form resolving to it) does nothing
  assert.equal(pushEntry(stack, haus, { ...haus, token: 'Häuser' }), stack);
  assert.equal(topMatchesToken(stack, haus, 'haus'), true);
  stack = pushEntry(stack, haus, tisch);
  assert.equal(stack.length, 1);
  assert.equal(topMatchesToken(stack, haus, 'Tisch'), true); // lemma of the top card
  assert.equal(topMatchesToken(stack, haus, 'Tische'), true); // the tapped form
  assert.equal(topMatchesToken(stack, haus, 'Haus'), false);
  assert.equal(pushEntry(stack, haus, tisch), stack);
  stack = pushEntry(stack, haus, missing);
  assert.equal(pushEntry(stack, haus, { kind: 'missing', token: 'quatschwort' }), stack);
  for (let i = 0; i < 50; i++) stack = pushEntry(stack, haus, i % 2 ? tisch : haus); // going back and forth is allowed
  assert.equal(stack.length, 52);
  assert.equal(popEntry(stack).length, 51);
  assert.deepEqual(popEntry([]), []);
  assert.equal(entryKey(tisch), 'w:2');
  assert.equal(entryKey({ kind: 'compound', token: 'Küchentisch', parts: [haus.word, tisch.word] as [W, W] }), 'compound:küchentisch');
});
