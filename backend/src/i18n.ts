import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Interface translations: one flat JSON file per language in src/i18n/ (en.json is the source of truth).
 * The app downloads the file for the user's primary language, so adding a language or fixing a word needs
 * NO app update: add/edit the file and redeploy the backend.
 */
const dir = join(dirname(fileURLToPath(import.meta.url)), 'i18n');

export interface UiStrings {
  language: string;
  version: string;
  strings: Record<string, string>;
  missing: number; // keys that fall back to English
}

export function loadUiStrings(baseDir = dir): Map<string, UiStrings> {
  const en = JSON.parse(readFileSync(join(baseDir, 'en.json'), 'utf8')) as Record<string, string>;
  const out = new Map<string, UiStrings>();
  for (const f of readdirSync(baseDir).filter((x) => x.endsWith('.json'))) {
    const code = f.replace(/\.json$/, '');
    const raw = readFileSync(join(baseDir, f), 'utf8');
    const own = JSON.parse(raw) as Record<string, string>;
    // English fills every gap, so a half-finished translation never shows raw keys
    const strings: Record<string, string> = { ...en };
    for (const [k, v] of Object.entries(own)) if (k in en && typeof v === 'string' && v.trim()) strings[k] = v;
    out.set(code, {
      language: code,
      version: createHash('sha1').update(raw).digest('hex').slice(0, 10),
      strings,
      missing: Object.keys(en).filter((k) => !(k in own) || !String(own[k]).trim()).length,
    });
  }
  return out;
}
