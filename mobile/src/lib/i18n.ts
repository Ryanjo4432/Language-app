// Interface translations. English is bundled (works offline on the very first start); every other language is downloaded
// from the backend (GET /v1/strings/<lang>) when the user picks it, and cached on the phone.
import en from '../i18n/en.json';

export type Key = keyof typeof en;

let current: Record<string, string> = en;

/** Replaces the active texts. Missing keys always fall back to English, so the UI never shows raw keys. */
export function setStrings(strings: Record<string, string> | null): void {
  current = strings ? { ...en, ...strings } : en;
}

export function translate(key: Key, vars?: Record<string, string | number>): string {
  let s = current[key] ?? (en as Record<string, string>)[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
