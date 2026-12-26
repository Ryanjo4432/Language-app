import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';

const TOKEN_KEY = 'lexi_token';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface ApiUser {
  id: string;
  email: string | null;
  isPremium: boolean;
  uiLang: string;
  learningLang: string;
  startLevel: string;
  dailyGoal: number;
}

export interface PackWord {
  id: number;
  lemma: string;
  article: string | null;
  pos: string;
  level: string;
  rank: number;
  definition: string;
  translation: string;
  definitionUi: string;
  /** lower-case inflected forms (used to look up words tapped in video subtitles) */
  forms?: string[];
  sentences: { level: string; text: string; translation: string }[];
}

export interface LanguageInfo {
  code: string;
  name: string;
  nativeName: string;
  learnable: boolean;
  uiSupported: boolean;
}

/** A language pack that exists on the server (one whole file per language to learn). */
export interface PackSummary {
  language: string;
  name: string;
  nativeName: string;
  explanationLanguage: string; // language of the explanations inside the file
  complete: boolean; // false => explanations are (partly) in the fallback language
  total: number;
  levels: Record<string, number>;
  version: string;
  sizeBytes: number;
}

export interface PackFile {
  language: string;
  name: string;
  nativeName: string;
  explanationLanguage: string;
  version: string;
  total: number;
  words: PackWord[];
}

let token: string | null = null;

export async function getToken(): Promise<string | null> {
  if (token) return token;
  try {
    token = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    token = null;
  }
  return token;
}
export async function setToken(t: string | null): Promise<void> {
  token = t;
  try {
    if (t) await SecureStore.setItemAsync(TOKEN_KEY, t);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

async function request<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean; timeoutMs?: number } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth !== false) {
    const t = await getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 15000);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    });
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, (data as any)?.error ?? `HTTP ${res.status}`);
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  async signup(uiLang: string) {
    const r = await request<{ token: string; user: ApiUser }>('/v1/auth/anonymous', { method: 'POST', body: { uiLang }, auth: false });
    await setToken(r.token);
    return r.user;
  },
  /** Gives the current (anonymous) account an e-mail + password. */
  async register(email: string, password: string) {
    const r = await request<{ token: string; user: ApiUser }>('/v1/auth/register', { method: 'POST', body: { email, password } });
    await setToken(r.token);
    return r.user;
  },
  /** The current token is sent along, so the server can move the progress of the anonymous account. */
  async login(email: string, password: string) {
    const r = await request<{ token: string; user: ApiUser }>('/v1/auth/login', { method: 'POST', body: { email, password } });
    await setToken(r.token);
    return r.user;
  },
  me: () => request<{ user: ApiUser }>('/v1/me').then((r) => r.user),
  patchMe: (body: Partial<Pick<ApiUser, 'uiLang' | 'learningLang' | 'startLevel' | 'dailyGoal'>>) =>
    request<{ user: ApiUser }>('/v1/me', { method: 'PATCH', body }).then((r) => r.user),
  deleteMe: () => request<void>('/v1/me', { method: 'DELETE' }),
  strings: (lang: string) => request<{ language: string; version: string; strings: Record<string, string> }>(`/v1/strings/${lang}`, { auth: false }),
  languages: () => request<{ languages: LanguageInfo[] }>('/v1/languages', { auth: false }).then((r) => r.languages),
  /** Packs a user with primary language `known` can learn (the server never lists their own language). */
  packs: (known: string) => request<{ packs: PackSummary[] }>(`/v1/packs?known=${known}`, { auth: false }).then((r) => r.packs),
  /** Downloads the whole language pack as ONE file (gzip is handled by the network layer). */
  downloadPack: (language: string, known: string) =>
    request<PackFile>(`/v1/packs/${language}?known=${known}`, { auth: false, timeoutMs: 120000 }),
  pushLearned: (items: { wordId: number; learnedAt: string; weekKey: string }[]) =>
    request<{ ok: true }>('/v1/sync/learned', { method: 'POST', body: { items } }),
  pullLearned: () => request<{ items: { wordId: number; learnedAt: string; weekKey: string }[] }>('/v1/sync/learned').then((r) => r.items),
  billingSync: () => request<{ isPremium: boolean }>('/v1/billing/sync', { method: 'POST', body: {} }),
};
