// Pure block-list helpers (no React Native imports, so they run in the unit tests).
// Keep splitUrl / ruleMatches in step with UrlMatch in mobile/modules/norot-usage/.../BlockRules.kt.

export interface BlockRule {
  /** "instagram.com" - no "www.", also matches sub-domains */
  host: string;
  /** "" = whole site, "/reels" = that page and everything under it, or one page when `exact` */
  path: string;
  exact: boolean;
}

export const ruleKey = (r: BlockRule) => `${r.host}|${r.path}|${r.exact ? 1 : 0}`;

export interface Preset {
  id: string;
  name: string;
  /** true = the whole site/app, false = one section (Reels / Shorts) */
  whole: boolean;
  rules: BlockRule[];
}

const site = (host: string): BlockRule => ({ host, path: '', exact: false });
const under = (host: string, path: string): BlockRule => ({ host, path, exact: false });

/** One tap presets. Sections are also blocked inside the official app (see BlockerService.SECTIONS). */
export const PRESETS: Preset[] = [
  { id: 'ig-reels', name: 'Instagram Reels', whole: false, rules: [under('instagram.com', '/reel'), under('instagram.com', '/reels')] },
  { id: 'yt-shorts', name: 'YouTube Shorts', whole: false, rules: [under('youtube.com', '/shorts')] },
  { id: 'fb-reels', name: 'Facebook Reels', whole: false, rules: [under('facebook.com', '/reel'), under('facebook.com', '/reels')] },
  { id: 'tiktok', name: 'TikTok', whole: true, rules: [site('tiktok.com')] },
  { id: 'instagram', name: 'Instagram', whole: true, rules: [site('instagram.com')] },
  { id: 'youtube', name: 'YouTube', whole: true, rules: [site('youtube.com'), site('youtu.be')] },
  { id: 'facebook', name: 'Facebook', whole: true, rules: [site('facebook.com')] },
  { id: 'x', name: 'X (Twitter)', whole: true, rules: [site('x.com'), site('twitter.com')] },
];

/** "https://www.instagram.com/reels/abc/?x=1" -> { host: "instagram.com", rest: "/reels/abc/?x=1" }; null if not an address. */
export function splitUrl(raw: string): { host: string; rest: string } | null {
  let s = raw.trim();
  if (!s || /\s/.test(s)) return null;
  s = s.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  const cut = s.search(/[/?#]/);
  let host = (cut >= 0 ? s.slice(0, cut) : s).toLowerCase();
  host = host.slice(host.lastIndexOf('@') + 1).split(':')[0]!;
  let rest = (cut >= 0 ? s.slice(cut) : '').split('#')[0]!;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.') || !/^[a-z0-9.-]+$/.test(host)) return null;
  for (const p of ['www.', 'm.', 'mobile.']) {
    if (host.startsWith(p)) {
      host = host.slice(p.length);
      break;
    }
  }
  if (rest.startsWith('?')) rest = `/${rest}`;
  return { host, rest };
}

const trimSlash = (p: string) => p.replace(/\/+$/, '');

export function ruleMatches(rule: BlockRule, url: string): boolean {
  const u = splitUrl(url);
  if (!u) return false;
  if (!(u.host === rule.host || u.host.endsWith(`.${rule.host}`))) return false;
  if (!rule.path) return true;
  if (rule.exact) {
    const [ap = '', aq = ''] = u.rest.split(/\?(.*)/s);
    const [bp = '', bq = ''] = rule.path.split(/\?(.*)/s);
    return trimSlash(ap) === trimSlash(bp) && aq === bq;
  }
  const path = trimSlash(u.rest.split('?')[0]!).toLowerCase();
  const prefix = trimSlash(rule.path.split('?')[0]!).toLowerCase();
  return path === prefix || path.startsWith(`${prefix}/`);
}

export type AddChoice = 'under' | 'exact' | 'site';

/**
 * What the user can block for an address they typed or pasted:
 *  instagram.com                         -> whole site only
 *  instagram.com/reels/Dg0Jpv9IzZs/      -> "everything under /reels" (default), "only this page", "whole site"
 */
export function choicesFor(raw: string): { host: string; firstSegment: string; exactPath: string; options: AddChoice[] } | null {
  const u = splitUrl(raw);
  if (!u) return null;
  const pathOnly = trimSlash(u.rest.split('?')[0]!);
  const seg = pathOnly.split('/').filter(Boolean)[0];
  if (!seg) return { host: u.host, firstSegment: '', exactPath: '', options: ['site'] };
  const exactPath = trimSlash(pathOnly) + (u.rest.includes('?') ? `?${u.rest.split(/\?(.*)/s)[1]}` : '');
  const deeper = pathOnly.split('/').filter(Boolean).length > 1 || u.rest.includes('?');
  return {
    host: u.host,
    firstSegment: `/${seg}`,
    exactPath,
    options: deeper ? ['under', 'exact', 'site'] : ['under', 'site'],
  };
}

/** The rules to add for a choice. Instagram/Facebook use both /reel and /reels, so both are added. */
export function rulesFor(raw: string, choice: AddChoice): BlockRule[] {
  const c = choicesFor(raw);
  if (!c) return [];
  if (choice === 'site' || !c.firstSegment) return [site(c.host)];
  if (choice === 'exact') return [{ host: c.host, path: c.exactPath, exact: true }];
  const seg = c.firstSegment.toLowerCase();
  if ((c.host === 'instagram.com' || c.host === 'facebook.com') && (seg === '/reel' || seg === '/reels')) {
    return [under(c.host, '/reel'), under(c.host, '/reels')];
  }
  return [under(c.host, c.firstSegment)];
}

export const presetOn = (p: Preset, rules: BlockRule[]) => {
  const have = new Set(rules.map(ruleKey));
  return p.rules.every((r) => have.has(ruleKey(r)));
};
