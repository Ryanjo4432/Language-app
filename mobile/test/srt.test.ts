import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeCue, normalizeForm, parseSrt, tokenize } from '../src/lib/srt';

const SRT = [
  '﻿1',
  '00:00:01,000 --> 00:00:03,500',
  'Das Haus ist <i>groß</i>.',
  '',
  '2',
  '00:00:04,200 --> 00:00:06,000',
  '{\\an8}Ich ging nach Hause,',
  'weil es regnete.',
  '',
  '00:01:02.5 --> 00:01:04.25',
  'Ohne Nummer &amp; mit Punkt.',
  '',
  '4',
  '00:02:00,000 --> 00:02:01,000',
  '   ',
  '',
].join('\r\n');

test('parseSrt: BOM, CRLF, tags, multi-line, missing index, dot decimals, empty cues', () => {
  const cues = parseSrt(SRT);
  assert.equal(cues.length, 3);
  assert.deepEqual(cues[0], { start: 1, end: 3.5, text: 'Das Haus ist groß.' });
  assert.equal(cues[1]!.text, 'Ich ging nach Hause,\nweil es regnete.');
  assert.equal(cues[2]!.start, 62.5);
  assert.equal(cues[2]!.end, 64.25);
  assert.equal(cues[2]!.text, 'Ohne Nummer & mit Punkt.');
});

test('activeCue finds the cue at a time, including gaps and overlaps', () => {
  const cues = parseSrt(SRT);
  assert.equal(activeCue(cues, 0.5), null);
  assert.equal(activeCue(cues, 1)!.text, 'Das Haus ist groß.');
  assert.equal(activeCue(cues, 3.5), null); // end is exclusive
  assert.equal(activeCue(cues, 5)!.text.startsWith('Ich ging'), true);
  assert.equal(activeCue(cues, 63)!.text.startsWith('Ohne'), true);
  assert.equal(activeCue(cues, 999), null);
  const overlap = parseSrt('1\n00:00:01,000 --> 00:00:10,000\nlang\n\n2\n00:00:02,000 --> 00:00:03,000\nkurz');
  assert.equal(activeCue(overlap, 5)!.text, 'lang');
});

test('tokenize keeps umlauts, hyphens and apostrophes inside words, punctuation outside', () => {
  const t = tokenize('Häuser, „Straße“ – geht\'s nicht-so?');
  assert.deepEqual(
    t.filter((x) => x.word).map((x) => x.text),
    ['Häuser', 'Straße', 'geht\'s', 'nicht-so'],
  );
  assert.equal(t.map((x) => x.text).join(''), 'Häuser, „Straße“ – geht\'s nicht-so?'); // lossless
});

test('normalizeForm lower-cases and trims edge hyphens / apostrophes', () => {
  assert.equal(normalizeForm('Häuser'), 'häuser');
  assert.equal(normalizeForm("-Haus'"), 'haus');
  assert.equal(normalizeForm('GEHEN'), 'gehen');
});
