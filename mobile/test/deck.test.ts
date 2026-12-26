import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Word } from '../src/lib/content';
import { buildDeck, maskSentence } from '../src/lib/deck';

const word = (id: number, lemma: string, level: string, sentences: [string, string][]): Word => ({
  id, lemma, level, rank: id, article: null, pos: 'x', definition: '', definitionUi: '', translation: `tr-${lemma}`,
  sentences: sentences.map(([l, text]) => ({ level: l, text, translation: `tr ${text}` })),
});

test('a sentence is masked in every form of the word, whole words only', () => {
  const go = new Set(['gehen', 'gehe', 'geht']);
  assert.equal(maskSentence('Wenn es nicht regnet, gehe ich.', go), 'Wenn es nicht regnet, _____ ich.');
  assert.equal(maskSentence('Geht er? Er geht!', go), '_____ er? Er _____!');
  assert.equal(maskSentence('Ich kann das.', new Set(['an'])), null); // "an" inside "kann" is not the word
  assert.equal(maskSentence('Viele Häuser sind groß.', new Set(['haus', 'häuser'])), 'Viele _____ sind groß.');
});

const words = [
  word(1, 'Haus', 'A1', [['A1', 'Das Haus ist rot.'], ['C1', 'Die Häuser verfallen.']]),
  word(2, 'Zwiebel', 'B1', [['A1', 'Die Zwiebel ist rund.'], ['C1', 'Beim Zwiebelschneiden weint er.']]),
];
const forms = new Map([[1, new Set(['haus', 'häuser'])], [2, new Set(['zwiebel'])]]);
const formsOf = (w: Word) => forms.get(w.id)!;

test('word cards: the level is the level of the word', () => {
  assert.deepEqual(buildDeck(words, 'words', '', formsOf).map((c) => c.word.id), [1, 2]);
  assert.deepEqual(buildDeck(words, 'words', 'B1', formsOf).map((c) => c.word.id), [2]);
  assert.equal(buildDeck(words, 'words', 'C2', formsOf).length, 0);
});

test('sentence cards: the level is the level of the sentence; words without a gap are left out', () => {
  const c1 = buildDeck(words, 'sentences', 'C1', formsOf);
  assert.deepEqual(c1.map((c) => [c.word.id, c.sentence!.masked, c.sentence!.full]), [[1, 'Die _____ verfallen.', 'Die Häuser verfallen.']]);
  assert.equal(buildDeck(words, 'sentences', '', formsOf).length, 2);
});
