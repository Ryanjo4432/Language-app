import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SubtitleError, decodeLatin1, decodeUtf16WithBom, detectFormat, kindOfFile, parseSubtitles } from '../src/lib/subtitles';

const SRT = '1\r\n00:00:01,000 --> 00:00:02,500\r\nHallo <i>Welt</i>\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nZweite Zeile\r\n';

const VTT = [
  'WEBVTT - Titel',
  '',
  'NOTE ein Kommentar',
  '',
  'STYLE',
  '::cue { color: red }',
  '',
  'intro',
  '00:01.000 --> 00:02.500 align:start position:0%',
  '<v Sprecher>Hallo <c.yellow>Welt</c></v>',
  '',
  '01:00:03.250 --> 01:00:04.000',
  'Eine Stunde später',
  '',
].join('\n');

const ASS = [
  '[Script Info]',
  'Title: x',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname',
  'Style: Default,Arial',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\an8}Hallo, Welt\\NZweite Zeile',
  'Comment: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,wird ignoriert',
  'Dialogue: 0,1:00:05.25,1:00:06.00,Default,,0,0,0,,Später',
].join('\r\n');

const MICRODVD = ['{1}{1}25.000', '{25}{75}Hallo|Welt', '{100}{150}{y:i}Kursiv'].join('\n');

const SBV = ['0:00:01.000,0:00:02.500', 'Hallo Welt', '', '0:01:00.000,0:01:02.000', 'Eine Minute', 'zweite Zeile'].join('\n');

const TTML = `<?xml version="1.0"?><tt xmlns="http://www.w3.org/ns/ttml"><body><div>
<p begin="00:00:01.000" end="00:00:02.500">Hallo<br/>Welt &amp; Co</p>
<p begin="3s" dur="1.5s">Zweite &#228;hnlich</p>
</div></body></tt>`;

const SAMI = `<SAMI><BODY>
<SYNC Start=1000><P Class=ENCC>Hallo<br>Welt
<SYNC Start=2500><P Class=ENCC>&nbsp;
<SYNC Start=4000><P Class=ENCC>Danach
</BODY></SAMI>`;

test('detectFormat recognises every format from the content, not the extension', () => {
  assert.equal(detectFormat(SRT), 'srt');
  assert.equal(detectFormat(VTT), 'vtt');
  assert.equal(detectFormat(ASS), 'ass');
  assert.equal(detectFormat(MICRODVD), 'microdvd');
  assert.equal(detectFormat(SBV), 'sbv');
  assert.equal(detectFormat(TTML), 'ttml');
  assert.equal(detectFormat(SAMI), 'sami');
  assert.equal(detectFormat('just some text'), null);
  assert.equal(detectFormat('﻿WEBVTT\n\n'), 'vtt');
});

test('SRT', () => {
  const { cues, format } = parseSubtitles(SRT);
  assert.equal(format, 'srt');
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo Welt' });
});

test('WebVTT: header, notes, style blocks, cue ids, settings, voice tags, mm:ss.mmm and hh:mm:ss.mmm', () => {
  const { cues, format } = parseSubtitles(VTT);
  assert.equal(format, 'vtt');
  assert.equal(cues.length, 2);
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo Welt' });
  assert.equal(cues[1]!.start, 3603.25);
});

test('ASS/SSA: dialogue lines, override tags, \\N line breaks, commas in the text, comments ignored', () => {
  const { cues, format } = parseSubtitles(ASS);
  assert.equal(format, 'ass');
  assert.equal(cues.length, 2);
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo, Welt\nZweite Zeile' });
  assert.equal(cues[1]!.start, 3605.25);
});

test('MicroDVD .sub: frame rate from the first line, | line breaks, style tags', () => {
  const { cues, format } = parseSubtitles(MICRODVD);
  assert.equal(format, 'microdvd');
  assert.deepEqual(cues[0], { start: 1, end: 3, text: 'Hallo\nWelt' });
  assert.deepEqual(cues[1], { start: 4, end: 6, text: 'Kursiv' });
});

test('YouTube SBV', () => {
  const { cues, format } = parseSubtitles(SBV);
  assert.equal(format, 'sbv');
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo Welt' });
  assert.equal(cues[1]!.text, 'Eine Minute\nzweite Zeile');
  assert.equal(cues[1]!.start, 60);
});

test('TTML / DFXP: begin/end, begin/dur, <br/>, entities', () => {
  const { cues, format } = parseSubtitles(TTML);
  assert.equal(format, 'ttml');
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo\nWelt & Co' });
  assert.deepEqual(cues[1], { start: 3, end: 4.5, text: 'Zweite ähnlich' });
});

test('SAMI: end time is the next SYNC, empty SYNC only closes the previous line', () => {
  const { cues, format } = parseSubtitles(SAMI);
  assert.equal(format, 'sami');
  assert.equal(cues.length, 2);
  assert.deepEqual(cues[0], { start: 1, end: 2.5, text: 'Hallo\nWelt' });
  assert.equal(cues[1]!.text, 'Danach');
});

test('errors: unknown format and empty files', () => {
  assert.throws(() => parseSubtitles('hello'), (e: unknown) => e instanceof SubtitleError && e.code === 'unsupported');
  assert.throws(() => parseSubtitles('1\n00:00:01,000 --> 00:00:02,000\n\n'), (e: unknown) => e instanceof SubtitleError && e.code === 'empty');
});

test('file kind detection by extension / mime', () => {
  assert.equal(kindOfFile('Film.MKV'), 'video');
  assert.equal(kindOfFile('clip', 'video/mp4'), 'video');
  for (const n of ['a.srt', 'a.vtt', 'a.ass', 'a.ssa', 'a.sub', 'a.sbv', 'a.ttml', 'a.dfxp', 'a.xml', 'a.smi', 'a.de.srt']) assert.equal(kindOfFile(n), 'subtitle', n);
  assert.equal(kindOfFile('notes.txt'), 'other');
});

test('encoding helpers: latin-1 umlauts and UTF-16 with BOM', () => {
  assert.equal(decodeLatin1(Uint8Array.from([0x48, 0xe4, 0x75, 0x73, 0x65, 0x72])), 'Häuser');
  assert.equal(decodeUtf16WithBom(Uint8Array.from([0xff, 0xfe, 0x48, 0x00, 0xe4, 0x00])), 'Hä');
  assert.equal(decodeUtf16WithBom(Uint8Array.from([0xfe, 0xff, 0x00, 0x48, 0x00, 0xe4])), 'Hä');
  assert.equal(decodeUtf16WithBom(Uint8Array.from([0x48, 0x65])), null);
});
