// "Hide pictures & videos" (Android): which apps the filter applies to and which picture / video servers it refuses.
// Pure data + helpers (tested in test/media-targets.test.ts); the filter itself is MediaFilterService.kt.

export interface MediaTarget {
  id: string;
  name: string;
  /** Android apps of this service */
  packages: string[];
  /** servers that deliver pictures / videos / sound ("ytimg.com" also covers "i.ytimg.com") */
  hosts: string[];
  /** true = videos keep playing, only pictures disappear (YouTube) */
  keepsVideo?: boolean;
}

export const MEDIA_TARGETS: MediaTarget[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    packages: ['com.google.android.youtube'],
    // thumbnails, Shorts covers, profile pictures and channel banners. Videos come from googlevideo.com, which stays allowed.
    hosts: ['ytimg.com', 'ggpht.com', 'yt3.googleusercontent.com', 'yt4.googleusercontent.com'],
    keepsVideo: true,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    packages: ['com.instagram.android', 'com.instagram.lite', 'com.instagram.barcelona'],
    hosts: ['cdninstagram.com', 'fbcdn.net'],
  },
  {
    id: 'facebook',
    name: 'Facebook',
    packages: ['com.facebook.katana', 'com.facebook.lite'],
    hosts: ['fbcdn.net'],
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    packages: ['com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.zhiliaoapp.musically.go'],
    hosts: ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'ibyteimg.com', 'ibytedtos.com', 'byteimg.com', 'muscdn.com'],
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    packages: ['com.twitter.android'],
    hosts: ['pbs.twimg.com', 'video.twimg.com'],
  },
];

/** Browsers: with "also in browsers" they stop loading pictures / videos from the chosen services' servers too. */
export const BROWSER_PACKAGES = [
  'com.android.chrome', 'com.chrome.beta', 'com.chrome.dev', 'com.chrome.canary',
  'com.brave.browser', 'com.brave.browser_beta', 'com.microsoft.emmx', 'com.vivaldi.browser', 'com.kiwibrowser.browser',
  'org.mozilla.firefox', 'org.mozilla.firefox_beta', 'org.mozilla.fenix', 'org.mozilla.focus',
  'com.sec.android.app.sbrowser', 'com.opera.browser', 'com.opera.mini.native', 'com.duckduckgo.mobile.android',
];

/** What the native filter needs: apps to send through it and server names to refuse. Empty lists = nothing to do. */
export function mediaConfig(ids: string[], browsers: boolean): { packages: string[]; hosts: string[] } {
  const chosen = MEDIA_TARGETS.filter((t) => ids.includes(t.id));
  if (chosen.length === 0) return { packages: [], hosts: [] };
  const packages = new Set(chosen.flatMap((t) => t.packages));
  if (browsers) BROWSER_PACKAGES.forEach((p) => packages.add(p));
  const hosts = new Set(chosen.flatMap((t) => t.hosts));
  return { packages: [...packages], hosts: [...hosts] };
}

/** Same check as MediaFilterService.isBlocked: the name itself or any sub-domain of a listed server. */
export function hostBlocked(name: string, hosts: string[]): boolean {
  const n = name.toLowerCase().replace(/\.$/, '');
  return hosts.some((h) => n === h || n.endsWith(`.${h}`));
}
