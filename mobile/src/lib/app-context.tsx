import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getLocales } from 'expo-localization';
import { ApiError, ApiUser, api, getToken, setToken } from './api';
import { startAds } from './ads';
import { FALLBACK_UI_LANGUAGES } from './config';
import { InstalledPack, countWords, getInstalledPack, installPack, packUpdateAvailable } from './content';
import { kvGet, kvSet, wipeLocalData } from './db';
import { wipeCardImages } from './cards';
import { Key, setStrings, translate } from './i18n';
import { restoreProgressIfEmpty, shareProgressWithAccount, syncLearned } from './learning';
import { BlockRule, applyBlockRules } from './blocker';
import { MEDIA_TARGETS, applyMediaFilter } from './media-filter';
import { NUDGE_MINUTES, applyNudges, hasUsageAccess, nudgesSupported } from './nudges';
import { initPurchases } from './purchases';
import { disableDailyReminder, enableDailyReminder } from './reminders';
import { setSpeechLanguage } from './speech';

export interface Settings {
  /** primary language = the language explanations and translations are shown in */
  uiLang: string;
  /** language being learned (null until the user picked one in the onboarding) */
  learningLang: string | null;
  startLevel: string;
  dailyGoal: number;
  onboarded: boolean;
  reminderOn: boolean;
  reminderHour: number;
  /** Android: warn me after `nudgeMinutes` in the apps listed in `nudgePackages` */
  nudgeOn: boolean;
  nudgeMinutes: number;
  nudgePackages: string[];
  /** Android: block the sites / Reels / Shorts in `blockRules` (needs the accessibility service) */
  blockOn: boolean;
  blockRules: BlockRule[];
  /** Android: "Hide pictures & videos" for the services in `mediaApps` (ids from MEDIA_TARGETS), local VPN */
  mediaOn: boolean;
  mediaApps: string[];
  mediaBrowsers: boolean;
}

type ContentState = 'loading' | 'ready' | 'error';

interface Ctx {
  ready: boolean;
  settings: Settings;
  user: ApiUser | null;
  isPremium: boolean;
  contentState: ContentState;
  /** true while a language pack is being downloaded */
  installing: boolean;
  /** Translates an interface text into the primary language (downloaded from the backend, cached on the phone). */
  t: (key: Key, vars?: Record<string, string | number>) => string;
  /** Loads the interface texts of a language right away (used while choosing the primary language). */
  previewLanguage: (code: string) => Promise<void>;
  learningName: string; // e.g. "German"
  learningNative: string; // e.g. "Deutsch"
  updateSettings: (p: Partial<Omit<Settings, 'uiLang' | 'learningLang'>>) => Promise<{ reminderDenied?: boolean }>;
  /** Downloads the pack for `learn` explained in `known`, then switches to it. Throws if the download fails (nothing changes). */
  applyLanguages: (known: string, learn: string) => Promise<void>;
  finishOnboarding: (p: { uiLang: string; learningLang: string; startLevel: string; dailyGoal: number }) => Promise<void>;
  refreshUser: () => Promise<void>;
  retryContent: () => Promise<void>;
  markPremium: () => Promise<void>;
  /** E-mail + password account. Both throw an ApiError when the server says no. */
  signUp: (email: string, password: string) => Promise<ApiUser>;
  signIn: (email: string, password: string) => Promise<ApiUser>;
  /** Back to an anonymous account; the words learned on this phone stay on it. */
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

function deviceUiLang(): string {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return FALLBACK_UI_LANGUAGES.some((l) => l.code === code) ? code : 'en';
}

const defaults = (): Settings => ({
  uiLang: deviceUiLang(),
  learningLang: null,
  startLevel: 'A1',
  dailyGoal: 10,
  onboarded: false,
  reminderOn: false,
  reminderHour: 19,
  nudgeOn: false,
  nudgeMinutes: NUDGE_MINUTES.default,
  nudgePackages: [],
  blockOn: false,
  blockRules: [],
  mediaOn: false,
  mediaApps: ['youtube'],
  mediaBrowsers: true,
});

const AppContext = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppContext);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(defaults);
  const [user, setUser] = useState<ApiUser | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [contentState, setContentState] = useState<ContentState>('loading');
  const [installing, setInstalling] = useState(false);
  const [stringsVersion, setStringsVersion] = useState(0);
  const [pack, setPack] = useState<InstalledPack | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const packRef = useRef(pack);
  packRef.current = pack;
  const lastRefresh = useRef(0);

  const applyUser = useCallback(async (u: ApiUser) => {
    setUser(u);
    setIsPremium(u.isPremium);
    await kvSet('user', JSON.stringify(u));
    await kvSet('is_premium', u.isPremium ? '1' : '0');
  }, []);

  /** Returns the signed-in user, creating the anonymous account on first launch. Works offline with the cached user. */
  const authenticate = useCallback(async (): Promise<ApiUser | null> => {
    try {
      if (await getToken()) return await api.me();
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) {
        const cached = await kvGet('user');
        return cached ? (JSON.parse(cached) as ApiUser) : null; // offline
      }
      await setToken(null);
    }
    try {
      return await api.signup(settingsRef.current.uiLang);
    } catch {
      return null;
    }
  }, []);

  const persist = useCallback(async (p: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...p };
    settingsRef.current = next;
    setSettings(next);
    const writes: Promise<unknown>[] = [];
    if (p.uiLang !== undefined) writes.push(kvSet('ui_lang', next.uiLang));
    if (p.learningLang !== undefined && next.learningLang) writes.push(kvSet('learning_lang', next.learningLang));
    if (p.startLevel !== undefined) writes.push(kvSet('start_level', next.startLevel));
    if (p.dailyGoal !== undefined) writes.push(kvSet('daily_goal', String(next.dailyGoal)));
    if (p.onboarded !== undefined) writes.push(kvSet('onboarded', next.onboarded ? '1' : '0'));
    if (p.reminderOn !== undefined) writes.push(kvSet('reminder_on', next.reminderOn ? '1' : '0'));
    if (p.reminderHour !== undefined) writes.push(kvSet('reminder_hour', String(next.reminderHour)));
    if (p.nudgeOn !== undefined) writes.push(kvSet('nudge_on', next.nudgeOn ? '1' : '0'));
    if (p.nudgeMinutes !== undefined) writes.push(kvSet('nudge_minutes', String(next.nudgeMinutes)));
    if (p.nudgePackages !== undefined) writes.push(kvSet('nudge_packages', JSON.stringify(next.nudgePackages)));
    if (p.blockOn !== undefined) writes.push(kvSet('block_on', next.blockOn ? '1' : '0'));
    if (p.blockRules !== undefined) writes.push(kvSet('block_rules', JSON.stringify(next.blockRules)));
    if (p.mediaOn !== undefined) writes.push(kvSet('media_on', next.mediaOn ? '1' : '0'));
    if (p.mediaApps !== undefined) writes.push(kvSet('media_apps', JSON.stringify(next.mediaApps)));
    if (p.mediaBrowsers !== undefined) writes.push(kvSet('media_browsers', next.mediaBrowsers ? '1' : '0'));
    await Promise.all(writes);
  }, []);

  /** Interface texts: cached copy first (instant, offline), then the backend (new/changed words need no app update). */
  const loadInterface = useCallback(async (code: string) => {
    if (code === 'en') {
      setStrings(null);
      setStringsVersion((v) => v + 1);
      return;
    }
    try {
      const cached = await kvGet(`strings:${code}`);
      if (cached) {
        setStrings((JSON.parse(cached) as { strings: Record<string, string> }).strings);
        setStringsVersion((v) => v + 1);
      }
    } catch {
      /* ignore a broken cache */
    }
    try {
      const fresh = await api.strings(code);
      await kvSet(`strings:${code}`, JSON.stringify(fresh));
      setStrings(fresh.strings);
      setStringsVersion((v) => v + 1);
    } catch {
      /* offline or language without a file: keep the cached texts / English */
    }
  }, []);

  // ---- bootstrap
  useEffect(() => {
    (async () => {
      const d = defaults();
      const [ui, learn, level, goal, onb, rem, remH, prem, installed, nOn, nMin, nPkgs] = await Promise.all([
        kvGet('ui_lang'), kvGet('learning_lang'), kvGet('start_level'), kvGet('daily_goal'), kvGet('onboarded'),
        kvGet('reminder_on'), kvGet('reminder_hour'), kvGet('is_premium'), getInstalledPack(),
        kvGet('nudge_on'), kvGet('nudge_minutes'), kvGet('nudge_packages'),
      ]);
      const [bOn, bRules, mOn, mApps, mBrowsers] = await Promise.all([
        kvGet('block_on'), kvGet('block_rules'), kvGet('media_on'), kvGet('media_apps'), kvGet('media_browsers'),
      ]);
      let mediaApps = d.mediaApps;
      try {
        const parsed = mApps ? JSON.parse(mApps) : null;
        if (Array.isArray(parsed)) mediaApps = parsed.filter((x): x is string => MEDIA_TARGETS.some((t) => t.id === x));
      } catch {
        /* broken value: keep the default */
      }
      let blockRules: BlockRule[] = [];
      try {
        const parsed = bRules ? JSON.parse(bRules) : [];
        if (Array.isArray(parsed)) {
          blockRules = parsed
            .filter((r) => r && typeof r.host === 'string' && typeof r.path === 'string')
            .map((r) => ({ host: r.host, path: r.path, exact: !!r.exact }));
        }
      } catch {
        /* broken value: empty list */
      }
      let nudgePackages: string[] = [];
      try {
        const parsed = nPkgs ? JSON.parse(nPkgs) : [];
        if (Array.isArray(parsed)) nudgePackages = parsed.filter((x): x is string => typeof x === 'string');
      } catch {
        /* broken value: start with an empty list */
      }
      const s: Settings = {
        uiLang: ui ?? d.uiLang,
        learningLang: learn,
        startLevel: level ?? d.startLevel,
        dailyGoal: goal ? Number(goal) : d.dailyGoal,
        onboarded: onb === '1' && !!learn, // onboarding includes choosing the language to learn
        reminderOn: rem === '1',
        reminderHour: remH ? Number(remH) : d.reminderHour,
        nudgeOn: nOn === '1',
        nudgeMinutes: nMin ? Number(nMin) : d.nudgeMinutes,
        nudgePackages,
        blockOn: bOn === '1',
        blockRules,
        mediaOn: mOn === '1',
        mediaApps,
        mediaBrowsers: mBrowsers ? mBrowsers === '1' : d.mediaBrowsers,
      };
      setSettings(s);
      settingsRef.current = s;
      setIsPremium(prem === '1');
      setPack(installed);
      if (s.learningLang) setSpeechLanguage(s.learningLang, installed?.name);
      await loadInterface(s.uiLang); // cached texts apply immediately; the backend refresh follows
      setReady(true);

      const u = await authenticate();
      if (u) await applyUser(u);

      if (!s.onboarded || !s.learningLang) {
        setContentState('ready');
        return;
      }
      // returning user: make sure the pack is on the device, refresh it silently when the server has a newer one
      try {
        if ((await countWords()) === 0 || !installed) {
          setContentState('loading');
          setPack(await installPack(s.learningLang, s.uiLang));
        } else if (await packUpdateAvailable(installed)) {
          setPack(await installPack(installed.language, installed.known));
        }
        setContentState('ready');
      } catch {
        setContentState((await countWords()) > 0 ? 'ready' : 'error');
      }
      if (u) {
        await restoreProgressIfEmpty();
        void syncLearned();
      }
    })().catch(() => setReady(true));
  }, [authenticate, applyUser, loadInterface]);

  // ---- purchases + ads (only after onboarding, so the consent / tracking prompts do not cover the intro)
  useEffect(() => {
    if (!user || !settings.onboarded) return;
    void initPurchases(user.id);
  }, [user?.id, settings.onboarded]);

  useEffect(() => {
    if (!settings.onboarded || isPremium || !user) return;
    const t = setTimeout(() => void startAds(), 1500);
    return () => clearTimeout(t);
  }, [settings.onboarded, isPremium, user?.id]);

  // ---- focus nudges (Android): keep the background check in step with the settings and the interface language.
  // If the user took "Usage access" away in the system settings, the switch turns itself off.
  useEffect(() => {
    if (!ready || !nudgesSupported) return;
    if (settings.nudgeOn && !hasUsageAccess()) {
      void persist({ nudgeOn: false });
      return;
    }
    applyNudges({ on: settings.nudgeOn, minutes: settings.nudgeMinutes, packages: settings.nudgePackages });
  }, [ready, settings.nudgeOn, settings.nudgeMinutes, settings.nudgePackages, stringsVersion, persist]);

  // Android may stop the background check (battery saver, app update): start it again whenever the app is opened
  useEffect(() => {
    if (!nudgesSupported) return;
    const sub = AppState.addEventListener('change', (st) => {
      const s = settingsRef.current;
      if (st === 'active' && s.nudgeOn && hasUsageAccess()) applyNudges({ on: true, minutes: s.nudgeMinutes, packages: s.nudgePackages });
    });
    return () => sub.remove();
  }, []);

  // ---- blocker (Android): the accessibility service reads the list from the phone's settings storage
  useEffect(() => {
    if (!ready) return;
    applyBlockRules(settings.blockOn, settings.blockRules);
  }, [ready, settings.blockOn, settings.blockRules]);

  // ---- media filter (Android): the native side saves the config and starts / stops the local VPN
  useEffect(() => {
    if (!ready) return;
    applyMediaFilter(settings.mediaOn, settings.mediaApps, settings.mediaBrowsers);
  }, [ready, settings.mediaOn, settings.mediaApps, settings.mediaBrowsers]);

  const refreshUser = useCallback(async () => {
    lastRefresh.current = Date.now();
    const asked = await getToken();
    try {
      const u = await api.me();
      if ((await getToken()) === asked) await applyUser(u); // not when the user signed in or out in the meantime
    } catch (e) {
      if (e instanceof ApiError && e.status === 401 && (await getToken()) === asked) {
        await setToken(null);
        const u = await authenticate();
        if (u) await applyUser(u);
      }
    }
  }, [applyUser, authenticate]);

  // re-read premium status when the app returns to the foreground (e.g. after a purchase or a manual DB change)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && Date.now() - lastRefresh.current > 15000) void refreshUser();
    });
    return () => sub.remove();
  }, [refreshUser]);

  const learningName = pack?.name ?? '';
  const learningNative = pack?.nativeName ?? '';

  const updateSettings = useCallback<Ctx['updateSettings']>(
    async (p) => {
      await persist(p);
      const next = settingsRef.current;
      if (p.startLevel !== undefined || p.dailyGoal !== undefined) {
        api.patchMe({ startLevel: next.startLevel as any, dailyGoal: next.dailyGoal as any }).catch(() => {});
      }
      let reminderDenied = false;
      if (next.reminderOn && (p.reminderOn !== undefined || p.reminderHour !== undefined || p.dailyGoal !== undefined)) {
        const ok = await enableDailyReminder(next.reminderHour, next.dailyGoal, packRef.current?.name ?? '');
        if (!ok) {
          reminderDenied = true;
          await persist({ reminderOn: false });
        }
      } else if (p.reminderOn === false) {
        await disableDailyReminder();
      }
      return { reminderDenied };
    },
    [persist],
  );

  const applyLanguages = useCallback<Ctx['applyLanguages']>(
    async (known, learn) => {
      if (known === learn) throw new Error('The language to learn must differ from your primary language.');
      setInstalling(true);
      setContentState('loading');
      try {
        const info = await installPack(learn, known); // throws => old course stays untouched
        setPack(info);
        await persist({ uiLang: known, learningLang: learn });
        setSpeechLanguage(learn, info.name);
        void loadInterface(known);
        setContentState('ready');
        api.patchMe({ uiLang: known, learningLang: learn }).catch(() => {});
        if (settingsRef.current.reminderOn) void enableDailyReminder(settingsRef.current.reminderHour, settingsRef.current.dailyGoal, info.name).catch(() => {});
      } catch (e) {
        setContentState((await countWords()) > 0 ? 'ready' : 'error');
        throw e;
      } finally {
        setInstalling(false);
      }
    },
    [persist, loadInterface],
  );

  const finishOnboarding = useCallback<Ctx['finishOnboarding']>(
    async (p) => {
      await applyLanguages(p.uiLang, p.learningLang);
      await updateSettings({ startLevel: p.startLevel, dailyGoal: p.dailyGoal, onboarded: true });
    },
    [applyLanguages, updateSettings],
  );

  /** After a successful purchase: unlock immediately, then let the server confirm. */
  const markPremium = useCallback(async () => {
    setIsPremium(true);
    await kvSet('is_premium', '1');
    try {
      await api.billingSync();
      await refreshUser();
    } catch {
      /* the RevenueCat webhook will update the server shortly */
    }
  }, [refreshUser]);

  const signUp = useCallback<Ctx['signUp']>(
    async (email, password) => {
      if (!(await getToken())) await authenticate(); // first start was offline: there is no account to upgrade yet
      const u = await api.register(email, password);
      await applyUser(u);
      return u;
    },
    [authenticate, applyUser],
  );

  const signIn = useCallback<Ctx['signIn']>(
    async (email, password) => {
      const u = await api.login(email, password);
      await applyUser(u);
      await shareProgressWithAccount();
      return u;
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    await setToken(null);
    await kvSet('is_premium', '0');
    await kvSet('user', 'null');
    setUser(null);
    setIsPremium(false);
    const u = await authenticate();
    if (u) await applyUser(u);
    await shareProgressWithAccount();
  }, [authenticate, applyUser]);

  const deleteAccount = useCallback(async () => {
    await api.deleteMe();
    await disableDailyReminder().catch(() => {});
    await setToken(null);
    wipeCardImages();
    await wipeLocalData();
    setStrings(null);
    setStringsVersion((v) => v + 1);
    const d = defaults();
    setSettings(d);
    settingsRef.current = d;
    setPack(null);
    setUser(null);
    setIsPremium(false);
    setContentState('ready');
    const u = await authenticate();
    if (u) await applyUser(u);
  }, [authenticate, applyUser]);

  const retryContent = useCallback(async () => {
    const s = settingsRef.current;
    if (!s.learningLang) return;
    setContentState('loading');
    try {
      setPack(await installPack(s.learningLang, s.uiLang));
      setContentState('ready');
    } catch {
      setContentState((await countWords()) > 0 ? 'ready' : 'error');
    }
  }, []);

  // a new function identity whenever the texts change makes every screen re-render with the new language
  const t = useCallback<Ctx['t']>((key, vars) => translate(key, vars), [stringsVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<Ctx>(
    () => ({
      t,
      previewLanguage: loadInterface,
      ready, settings, user, isPremium, contentState, installing, learningName, learningNative,
      updateSettings, applyLanguages, finishOnboarding, refreshUser, retryContent, markPremium, signUp, signIn, signOut, deleteAccount,
    }),
    [t, loadInterface, ready, settings, user, isPremium, contentState, installing, learningName, learningNative, updateSettings, applyLanguages, finishOnboarding, refreshUser, retryContent, markPremium, signUp, signIn, signOut, deleteAccount],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
