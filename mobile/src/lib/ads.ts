import { Platform } from 'react-native';
import * as TrackingTransparency from 'expo-tracking-transparency';
import { ADS_EVERY_N_WORDS } from './config';
import { kvGet, kvSet } from './db';

// The AdMob module is native: it does not exist in Expo Go. Load it defensively so the rest of the app still runs.
let Ads: any = null;
try {
  Ads = require('react-native-google-mobile-ads');
} catch {
  Ads = null;
}

const REAL_UNIT = Platform.select({
  ios: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS,
  android: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID,
});

let started = false;
let interstitial: any = null;
let loaded = false;
let nonPersonalized = false;

export const adsAvailable = () => !!Ads;

function unitId(): string {
  // Never request real ads while developing (invalid-traffic risk -> AdMob account ban)
  if (__DEV__ || !REAL_UNIT) return Ads.TestIds.INTERSTITIAL;
  return REAL_UNIT;
}

function loadInterstitial() {
  if (!Ads) return;
  try {
    loaded = false;
    interstitial = Ads.InterstitialAd.createForAdRequest(unitId(), { requestNonPersonalizedAdsOnly: nonPersonalized });
    interstitial.addAdEventListener(Ads.AdEventType.LOADED, () => {
      loaded = true;
    });
    interstitial.addAdEventListener(Ads.AdEventType.CLOSED, () => loadInterstitial());
    interstitial.addAdEventListener(Ads.AdEventType.ERROR, () => {
      loaded = false;
      setTimeout(loadInterstitial, 30000);
    });
    interstitial.load();
  } catch {
    /* ignore */
  }
}

/**
 * 1) iOS App Tracking Transparency prompt  2) Google UMP consent form (GDPR / US states)  3) start AdMob.
 * Only call for free users. Safe to call repeatedly.
 */
export async function startAds(): Promise<void> {
  if (started || !Ads) return;
  started = true;
  try {
    if (Platform.OS === 'ios') {
      const cur = await TrackingTransparency.getTrackingPermissionsAsync();
      const res = cur.status === 'undetermined' ? await TrackingTransparency.requestTrackingPermissionsAsync() : cur;
      nonPersonalized = res.status !== 'granted';
    }
    let canRequest = true;
    try {
      const info = await Ads.AdsConsent.gatherConsent();
      canRequest = info.canRequestAds;
    } catch {
      /* consent form failed to load: fall back to non-personalised ads */
      nonPersonalized = true;
    }
    if (!canRequest) return;
    await Ads.default().initialize();
    loadInterstitial();
  } catch {
    started = false;
  }
}

/** Resolves when the ad was closed (or immediately if no ad is ready: ads must never block learning). */
export async function showInterstitial(): Promise<void> {
  if (!Ads || !interstitial || !loaded) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      unsub?.();
      clearTimeout(timer);
      resolve();
    };
    const unsub = interstitial.addAdEventListener(Ads.AdEventType.CLOSED, done);
    const timer = setTimeout(done, 90000);
    interstitial.show().catch(done);
  });
}

/**
 * Call each time a free user finishes looking at a NEW word.
 * After every ADS_EVERY_N_WORDS words a full-screen ad is shown. Premium users never see ads.
 */
export async function afterWordFinished(isPremium: boolean): Promise<void> {
  if (isPremium) return;
  const n = Number((await kvGet('words_since_ad')) ?? '0') + 1;
  if (n >= ADS_EVERY_N_WORDS) {
    await kvSet('words_since_ad', '0');
    await showInterstitial();
  } else {
    await kvSet('words_since_ad', String(n));
  }
}

/** "Privacy & ads" button in Settings (required for EEA/UK users to be able to change their consent). */
export async function openPrivacyOptions(): Promise<boolean> {
  if (!Ads) return false;
  try {
    await Ads.AdsConsent.showPrivacyOptionsForm();
    return true;
  } catch {
    return false;
  }
}
