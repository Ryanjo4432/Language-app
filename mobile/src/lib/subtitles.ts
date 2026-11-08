// Subtitle files of all major formats -> cues. Pure code (no React / native imports) so it can be unit-tested with node.
//
// Supported: SRT, WebVTT (.vtt), ASS / SSA (.ass .ssa), MicroDVD (.sub), YouTube SBV (.sbv), TTML / DFXP / XML (.ttml .dfxp .xml), SAMI (.smi .sami)
// Not supported: image based subtitles (VobSub .idx/.sub, PGS .sup) - they contain pictures, not text.
import { Cue, cleanCueText, parseSrt } from './srt';

export type SubtitleFormat = 'srt' | 'vtt' | 'ass' | 'microdvd' | 'sbv' | 'ttml' | 'sami';

export const SUBTITLE_EXTENSIONS = ['srt', 'vtt', 'ass', 'ssa', 'sub', 'sbv', 'ttml', 'dfxp', 'xml', 'smi', 'sami'];
export const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', '3gp', 'ts', 'mpg', 'mpeg', 'wmv', 'flv'];
export const SUBTITLE_FORMAT_LABEL = 'SRT, VTT, ASS/SSA, SUB, SBV, TTML/DFXP, SMI';

export class SubtitleError extends Error {
  constructor(
    public code: 'unsupported' | 'empty',
    message: string,
  ) {
    super(message);
  }
}

const extOf = (name: string) => (name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '');

export function kindOfFile(name: string, mime?: string | null): 'video' | 'subtitle' | 'other' {
  const ext = extOf(name);
  if (SUBTITLE_EXTENSIONS.includes(ext)) return 'subtitle';
  if (VIDEO_EXTENSIONS.includes(ext) || (mime ?? '').startsWith('video/')) return 'video';
  return 'other';
}

// ---------------------------------------------------------------- encoding helpers (bytes -> text)
export function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]!);
  return out;
}

/** UTF-16 with BOM (common for .smi / .ass from Windows tools). Returns null when there is no UTF-16 BOM. */
export function decodeUtf16WithBom(bytes: Uint8Array): string | null {
  const le = bytes[0] === 0xff && bytes[1] === 0xfe;
  const be = bytes[0] === 0xfe && bytes[1] === 0xff;
  if (!le && !be) return null;
  let out = '';
  for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode(le ? bytes[i]! | (bytes[i + 1]! << 8) : (bytes[i]! << 8) | bytes[i + 1]!);
  return out;
}

// ---------------------------------------------------------------- format detection
export function detectFormat(text: string): SubtitleFormat | null {
  const t = text.replace(/^﻿/, '');
  const head = t.slice(0, 2000);
  if (/^\s*WEBVTT/.test(head)) return 'vtt';
  if (/\[Script Info\]|\[Events\]/i.test(t)) return 'ass';
  if (/<sami[\s>]/i.test(head) || /<sync\s+start/i.test(t)) return 'sami';
  if (/<tt[\s>]/i.test(head) || (/<p\s[^>]*begin=/i.test(t) && /<\/p>/i.test(t))) return 'ttml';
  if (/^\s*\{\d+\}\{\d+\}/m.test(t)) return 'microdvd';
  if (/^\d+:\d{2}:\d{2}\.\d{1,3},\d+:\d{2}:\d{2}\.\d{1,3}\s*$/m.test(t)) return 'sbv';
  if (t.includes('-->')) return 'srt';
  return null;
}

// ---------------------------------------------------------------- ASS / SSA
function parseAss(text: string): Cue[] {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  let inEvents = false;
  let fields: string[] = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
  const cues: Cue[] = [];
  const time = (s: string) => {
    const m = s.trim().match(/^(\d+):(\d{2}):(\d{2})[.:](\d{1,3})$/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]!.padEnd(2, '0').slice(0, 3)) / (m[4]!.length >= 3 ? 1000 : 100) : null;
  };
  for (const line of lines) {
    const l = line.trim();
    if (/^\[.*\]$/.test(l)) {
      inEvents = l.toLowerCase() === '[events]';
      continue;
    }
    if (!inEvents) continue;
    if (/^format:/i.test(l)) {
      fields = l.slice(l.indexOf(':') + 1).split(',').map((x) => x.trim().toLowerCase());
      continue;
    }
    if (!/^dialogue:/i.test(l)) continue;
    const parts = l.slice(l.indexOf(':') + 1).trimStart().split(',');
    const textIdx = fields.indexOf('text') >= 0 ? fields.indexOf('text') : fields.length - 1;
    const start = time(parts[fields.indexOf('start')] ?? '');
    const end = time(parts[fields.indexOf('end')] ?? '');
    if (start === null || end === null) continue;
    const raw = parts.slice(textIdx).join(','); // the text itself may contain commas
    const body = cleanCueText(raw.replace(/\\N/gi, '\n').replace(/\\h/g, ' ').replace(/\{[^}]*\}/g, ''));
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- MicroDVD (.sub), frame based
function parseMicroDvd(text: string): Cue[] {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  let fps = 23.976;
  const cues: Cue[] = [];
  lines.forEach((line, i) => {
    const m = line.match(/^\s*\{(\d+)\}\{(\d+)\}(.*)$/);
    if (!m) return;
    // the first line of many files is "{1}{1}23.976" = frame rate
    if (i === 0 && m[1] === '1' && m[2] === '1' && /^\d+(\.\d+)?$/.test(m[3]!.trim())) {
      fps = Number(m[3]!.trim());
      return;
    }
    const body = cleanCueText(m[3]!.replace(/\{[^}]*\}/g, '').replace(/\|/g, '\n'));
    if (body) cues.push({ start: Number(m[1]) / fps, end: Number(m[2]) / fps, text: body });
  });
  return cues.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- SBV (YouTube)
function parseSbv(text: string): Cue[] {
  const cues: Cue[] = [];
  const t = (s: string) => {
    const m = s.match(/^(\d+):(\d{2}):(\d{2})\.(\d{1,3})$/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]!.padEnd(3, '0')) / 1000 : null;
  };
  for (const block of text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const m = lines[0]!.trim().match(/^(\S+),(\S+)$/);
    if (!m) continue;
    const start = t(m[1]!);
    const end = t(m[2]!);
    const body = cleanCueText(lines.slice(1).join('\n'));
    if (start !== null && end !== null && body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- TTML / DFXP
function ttmlTime(v: string | undefined, fallbackFps = 30): number | null {
  if (!v) return null;
  let m = v.match(/^(\d+):(\d{2}):(\d{2})(?:[.,](\d+))?$/);
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number('0.' + m[4]) : 0);
  m = v.match(/^(\d+):(\d{2}):(\d{2}):(\d+)$/); // hh:mm:ss:frames
  if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / fallbackFps;
  m = v.match(/^(\d+(?:\.\d+)?)(ms|s|m|h)$/);
  if (m) return Number(m[1]) * { ms: 0.001, s: 1, m: 60, h: 3600 }[m[2] as 'ms' | 's' | 'm' | 'h'];
  return null;
}

function parseTtml(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const m of text.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)) {
    const attrs = m[1]!;
    const attr = (name: string) => attrs.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1];
    const start = ttmlTime(attr('begin'));
    let end = ttmlTime(attr('end'));
    if (end === null && start !== null) {
      const dur = ttmlTime(attr('dur'));
      if (dur !== null) end = start + dur;
    }
    if (start === null || end === null) continue;
    const body = cleanCueText(m[2]!.replace(/<br\s*\/?>/gi, '\n'));
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- SAMI (.smi)
function parseSami(text: string): Cue[] {
  const syncs = [...text.matchAll(/<sync\s+start\s*=\s*["']?(\d+)["']?[^>]*>([\s\S]*?)(?=<sync\s|<\/body>|$)/gi)];
  const cues: Cue[] = [];
  syncs.forEach((m, i) => {
    const body = cleanCueText(m[2]!.replace(/<br\s*\/?>/gi, '\n').replace(/&nbsp;/gi, ' '));
    const start = Number(m[1]) / 1000;
    const end = i + 1 < syncs.length ? Number(syncs[i + 1]![1]) / 1000 : start + 4;
    if (body) cues.push({ start, end, text: body }); // an empty SYNC just ends the previous line
  });
  return cues.sort((a, b) => a.start - b.start);
}

/** Parses subtitle text of any supported format (the format is detected from the content). */
export function parseSubtitles(text: string): { cues: Cue[]; format: SubtitleFormat } {
  const format = detectFormat(text);
  if (!format) throw new SubtitleError('unsupported', 'Unknown subtitle format');
  const cues =
    format === 'srt' || format === 'vtt'
      ? parseSrt(text)
      : format === 'ass'
        ? parseAss(text)
        : format === 'microdvd'
          ? parseMicroDvd(text)
          : format === 'sbv'
            ? parseSbv(text)
            : format === 'ttml'
              ? parseTtml(text)
              : parseSami(text);
  if (!cues.length) throw new SubtitleError('empty', 'No subtitle lines found');
  return { cues, format };
}
