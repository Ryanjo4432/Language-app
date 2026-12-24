// Checks the prebuilt word files before they go into the database.   npm run content:validate
// Errors stop the run (exit code 1); warnings are hints for the proof-reader.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS, isMain, parseArgs } from './util.js';

const ARTICLES = ['der', 'die', 'das'];
/** Every word has exactly one example sentence per level, easy -> hard. */
const SENTENCE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export interface Report {
  errors: string[];
  warnings: string[];
  words: number;
}

export function validateDir(dir: string): Report {
  const errors: string[] = [];
  const warnings: string[] = [];
  let words = 0;

  const langFile = join(dir, 'languages.json');
  const languages: { code: string; learnable: boolean }[] = existsSync(langFile) ? JSON.parse(readFileSync(langFile, 'utf8')) : [];
  const codes = new Set(languages.map((l) => l.code));
  if (!existsSync(langFile)) errors.push('languages.json is missing');

  const known = new Map<string, Set<string>>(); // language -> "lemma|pos"
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.words.json')).sort()) {
    let file: any;
    try {
      file = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch (e: any) {
      errors.push(`${f}: invalid JSON (${e.message})`);
      continue;
    }
    if (!codes.has(file.language)) errors.push(`${f}: language "${file.language}" is not listed in languages.json`);
    else if (!languages.find((l) => l.code === file.language)!.learnable) errors.push(`${f}: language "${file.language}" must have "learnable": true`);
    if (!Array.isArray(file.words)) {
      errors.push(`${f}: "words" must be an array`);
      continue;
    }
    const seen = new Set<string>();
    if (!known.has(file.language)) known.set(file.language, new Set());
    file.words.forEach((w: any, idx: number) => {
      words++;
      const where = `${f} #${idx + 1} (${w?.lemma ?? '?'})`;
      const err = (m: string) => errors.push(`${where}: ${m}`);
      const warn = (m: string) => warnings.push(`${where}: ${m}`);
      if (typeof w?.lemma !== 'string' || !w.lemma.trim()) return err('lemma missing');
      if (typeof w.pos !== 'string' || !w.pos.trim()) err('pos missing');
      if (!LEVELS.includes(w.level)) err(`level must be one of ${LEVELS.join(', ')}`);
      const key = `${w.lemma}|${w.pos}`;
      if (seen.has(key)) err('duplicate lemma + pos in this file');
      seen.add(key);
      known.get(file.language)!.add(key);
      if (file.language === 'de') {
        if (w.pos === 'noun' && !ARTICLES.includes(w.article)) err('German nouns need article der / die / das');
        if (w.pos !== 'noun' && w.article) err('only nouns have an article');
      }
      if (typeof w.definition !== 'string' || w.definition.trim().length < 5) err('definition (in the learned language) missing');

      const uis = Object.keys(w.tr ?? {});
      if (!uis.length) err('needs at least one explanation language in "tr"');
      for (const ui of uis) {
        if (!codes.has(ui)) err(`explanation language "${ui}" is not listed in languages.json`);
        const t = w.tr[ui];
        if (!Array.isArray(t) || t.length !== 2 || t.some((x: unknown) => typeof x !== 'string' || !(x as string).trim()))
          err(`tr.${ui} must be ["translation", "explanation"]`);
      }

      if (!Array.isArray(w.s) || w.s.length !== SENTENCE_LEVELS.length) return err(`exactly ${SENTENCE_LEVELS.length} example sentences are required (levels ${SENTENCE_LEVELS.join(', ')})`);
      const stem = w.lemma.toLowerCase().slice(0, Math.max(3, Math.min(w.lemma.length - 2, 5)));
      let withWord = 0;
      w.s.forEach((s: any, i: number) => {
        if (!Array.isArray(s) || typeof s[1] !== 'string' || !s[1].trim()) return err(`sentence ${i + 1} is empty`);
        if (s[0] !== SENTENCE_LEVELS[i]) err(`sentence ${i + 1}: level must be ${SENTENCE_LEVELS[i]}, not "${s[0]}" (levels ${SENTENCE_LEVELS.join(', ')} in this order)`);
        for (const ui of uis) if (typeof s[2]?.[ui] !== 'string' || !s[2][ui].trim()) err(`sentence ${i + 1}: missing "${ui}" translation`);
        if (s[1].length > 220) warn(`sentence ${i + 1} is very long (${s[1].length} characters)`);
        if (s[1].toLowerCase().includes(stem)) withWord++;
      });
      if (withWord < 3) warn('fewer than 3 sentences visibly contain the word (fine for irregular verbs, otherwise check)');
    });
  }
  // inflected forms (used by the subtitle feature)
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.forms.json')).sort()) {
    let file: any;
    try {
      file = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch (e: any) {
      errors.push(`${f}: invalid JSON (${e.message})`);
      continue;
    }
    const keys = known.get(file.language);
    if (!keys) {
      errors.push(`${f}: no word file for language "${file.language}"`);
      continue;
    }
    const owner = new Map<string, string>(); // form -> word key
    for (const [key, list] of Object.entries<any>(file.forms ?? {})) {
      if (!keys.has(key)) errors.push(`${f}: "${key}" is not a word in the word files`);
      if (!Array.isArray(list) || list.some((x) => typeof x !== 'string' || !x.trim())) {
        errors.push(`${f}: "${key}" must be a list of non-empty strings`);
        continue;
      }
      for (const form of list) {
        const lc = form.toLowerCase();
        const other = owner.get(lc);
        if (other && other !== key) warnings.push(`${f}: form "${form}" belongs to both "${other}" and "${key}" (the first one wins in the app)`);
        owner.set(lc, other ?? key);
      }
    }
    const missing = [...keys].filter((k) => !(k in (file.forms ?? {})));
    if (missing.length) warnings.push(`${f}: ${missing.length} words have no forms entry (only the lemma itself can be found in subtitles): ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', ...' : ''}`);
  }
  if (!words) errors.push('no words found');
  return { errors, warnings, words };
}

if (isMain(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2));
  const r = validateDir(String(a.dir ?? 'src/seed/data'));
  r.warnings.forEach((w) => console.warn('warning:', w));
  r.errors.forEach((e) => console.error('ERROR:  ', e));
  console.log(`${r.words} words checked: ${r.errors.length} errors, ${r.warnings.length} warnings`);
  process.exit(r.errors.length ? 1 : 0);
}
