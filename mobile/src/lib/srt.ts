// Pure helpers for the video-subtitle feature (no React / native imports, so they can be unit-tested with node).

export interface Cue {
  start: number; // seconds
  end: number;
  text: string; // lines separated by \n
}

// hours are optional (WebVTT allows mm:ss.mmm)
const TIME = /(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[,.](\d{1,3}))?/;

function toSeconds(m: RegExpMatchArray): number {
  const ms = m[4] ? Number(m[4].padEnd(3, '0')) : 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + ms / 1000;
}

function cleanText(s: string): string {
  return s
    .replace(/<[^>]+>/g, '') // <i>, <b>, <font ...>
    .replace(/\{\\[^}]*\}/g, '') // {\an8} style tags
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

export function cleanCueText(s: string): string {
  return cleanText(s);
}

/** Parses SRT and WebVTT (tolerates BOM, CRLF, missing index lines, "." instead of "," in times, cue settings, tags). */
export function parseSrt(input: string): Cue[] {
  const text = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const cues: Cue[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i]!.split('-->');
    const ma = a!.match(TIME);
    const mb = b!.match(TIME);
    if (!ma || !mb) continue;
    const body = cleanText(lines.slice(i + 1).join('\n'));
    if (!body) continue;
    cues.push({ start: toSeconds(ma), end: toSeconds(mb), text: body });
  }
  return cues.sort((x, y) => x.start - y.start);
}

/** The cue shown at time `t` (binary search; cues are sorted by start). */
export function activeCue(cues: Cue[], t: number): Cue | null {
  let lo = 0;
  let hi = cues.length - 1;
  let best = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid]!.start <= t) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  // overlapping cues: look a few entries back for one that still covers t
  for (let k = best; k >= 0 && k > best - 4; k--) if (t < cues[k]!.end) return cues[k]!;
  return null;
}

export interface Token {
  text: string;
  word: boolean;
}

const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu;

/** Splits one subtitle line into tappable words and the punctuation/spaces between them. */
export function tokenize(line: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of line.matchAll(WORD)) {
    if (m.index! > last) out.push({ text: line.slice(last, m.index), word: false });
    out.push({ text: m[0], word: true });
    last = m.index! + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), word: false });
  return out;
}

/** Key used to look a tapped word up in the forms table. */
export function normalizeForm(token: string): string {
  return token.replace(/^[-'’]+|[-'’]+$/g, '').toLowerCase();
}
