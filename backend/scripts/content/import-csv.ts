// Turns a spreadsheet export (CSV, UTF-8) into a word file.
//   npm run content:import -- wordlists/de.csv --lang de
//   -> src/seed/data/de.imported.words.json   (override with --out)
// Then: npm run content:validate && npm run seed
//
// Header (first row) - column order does not matter, only the names:
//   lemma, article, pos, level, definition,
//   translation_<ui>, explanation_<ui>            one pair per explanation language, e.g. translation_en, explanation_en
//   s1_level, s1_text, s1_<ui> ... s6_level, s6_text, s6_<ui>     (6 example sentences, levels A1, A2, B1, B2, C1, C2 in this order)
// Inflected forms (for the subtitle feature) can be imported with a second CSV: columns lemma, pos, forms
// where forms is separated by | (example: Haus,noun,Hauses|Häuser|Häusern)  ->  src/seed/data/<lang>.imported.forms.json
// Excel: "Save as" -> "CSV UTF-8". Words keep the order of the rows (that is the learning order inside a level).
import { readFileSync, writeFileSync } from 'node:fs';
import { isMain, parseArgs } from './util.js';

/** RFC 4180 CSV parser (quotes, commas and line breaks inside quoted cells, "" escapes). Also accepts ; as separator. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export function csvToWords(text: string): { lemma: string; article: string | null; pos: string; level: string; definition: string; tr: Record<string, [string, string]>; s: [string, string, Record<string, string>][] }[] {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error('empty CSV');
  const col = header.map((h) => h.trim());
  const uis = col.filter((c) => c.startsWith('translation_')).map((c) => c.slice('translation_'.length));
  if (!uis.length) throw new Error('need at least one translation_<ui> column (e.g. translation_en)');
  return rows.map((r, n) => {
    const get = (name: string) => (r[col.indexOf(name)] ?? '').trim();
    for (const need of ['lemma', 'pos', 'level', 'definition']) if (col.indexOf(need) < 0) throw new Error(`column "${need}" is missing`);
    return {
      lemma: get('lemma'),
      article: get('article') || null,
      pos: get('pos').toLowerCase(),
      level: get('level').toUpperCase(),
      definition: get('definition'),
      tr: Object.fromEntries(uis.map((u) => [u, [get(`translation_${u}`), get(`explanation_${u}`)] as [string, string]])),
      s: [1, 2, 3, 4, 5, 6].map((i) => [get(`s${i}_level`).toUpperCase(), get(`s${i}_text`), Object.fromEntries(uis.map((u) => [u, get(`s${i}_${u}`)]))] as [string, string, Record<string, string>]),
    };
  });
}

export function isFormsCsv(text: string): boolean {
  const header = (parseCsv(text)[0] ?? []).map((h) => h.trim());
  return header.includes('forms') && !header.includes('definition');
}

/** lemma,pos,forms  ->  { "lemma|pos": [forms...] }  (forms separated by |) */
export function csvToForms(text: string): Record<string, string[]> {
  const [header, ...rows] = parseCsv(text);
  const col = (header ?? []).map((h) => h.trim());
  const out: Record<string, string[]> = {};
  for (const r of rows) {
    const lemma = (r[col.indexOf('lemma')] ?? '').trim();
    const pos = (r[col.indexOf('pos')] ?? '').trim().toLowerCase();
    if (!lemma || !pos) continue;
    out[`${lemma}|${pos}`] = (r[col.indexOf('forms')] ?? '').split('|').map((x) => x.trim()).filter(Boolean);
  }
  return out;
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  const input = a._[0];
  if (!input) {
    console.log('Usage: npm run content:import -- <file.csv> --lang de [--out src/seed/data/de.imported.words.json]');
    process.exit(1);
  }
  const lang = String(a.lang ?? 'de');
  const text = readFileSync(input, 'utf8');
  if (isFormsCsv(text)) {
    const forms = csvToForms(text);
    const out = String(a.out ?? `src/seed/data/${lang}.imported.forms.json`);
    writeFileSync(out, JSON.stringify({ language: lang, forms }, null, 1));
    console.log(`Wrote forms for ${Object.keys(forms).length} words to ${out}. Next: npm run content:validate && npm run seed`);
  } else {
    const words = csvToWords(text);
    const out = String(a.out ?? `src/seed/data/${lang}.imported.words.json`);
    writeFileSync(out, JSON.stringify({ language: lang, words }, null, 1));
    console.log(`Wrote ${words.length} words to ${out}. Next: npm run content:validate && npm run seed`);
  }
}
