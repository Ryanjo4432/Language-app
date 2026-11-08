import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { NoRotUsage, LaunchableApp, usageSupported } from '../../modules/norot-usage';
import { translate } from './i18n';

/**
 * "Focus nudges": a notification when the user has spent the chosen number of minutes in social / video apps.
 * Android only. iOS does not let an app see which other app is open (Screen Time needs a special Apple entitlement).
 */
export const nudgesSupported = Platform.OS === 'android' && usageSupported;

export const NUDGE_MINUTES = { min: 5, max: 180, step: 5, presets: [10, 15, 30, 45, 60] as const, default: 15 };

/** Apps that most often eat time. Only the ones installed on the phone are pre-selected. */
export const DISTRACTING_PACKAGES = [
  'com.instagram.android', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.google.android.youtube',
  'com.facebook.katana', 'com.facebook.lite', 'com.twitter.android', 'com.snapchat.android', 'com.reddit.frontpage',
  'com.pinterest', 'com.tumblr', 'com.linkedin.android', 'com.netflix.mediaclient', 'tv.twitch.android.app',
  'com.instagram.barcelona', 'org.telegram.messenger', 'com.discord', 'com.zhiliaoapp.musically.go',
  'com.google.android.apps.youtube.music', 'com.amazon.avod.thirdpartyclient', 'com.disney.disneyplus',
];

export const hasUsageAccess = (): boolean => (nudgesSupported ? NoRotUsage.hasUsageAccess() : false);
export const openUsageAccessSettings = (): void => NoRotUsage.openUsageAccessSettings();
export const installedApps = (): Promise<LaunchableApp[]> => (nudgesSupported ? NoRotUsage.getLaunchableApps() : Promise.resolve([]));

/** Asks for the notification permission (Android 13+ shows the system pop-up). */
export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    return perm.granted;
  } catch {
    return false;
  }
}

/** The apps from DISTRACTING_PACKAGES that are installed on this phone. */
export async function defaultWatchedPackages(): Promise<string[]> {
  const apps = await installedApps();
  const have = new Set(apps.map((a) => a.packageName));
  return DISTRACTING_PACKAGES.filter((p) => have.has(p));
}

/** Pushes the current settings to the background check. {app} and {minutes} stay in the texts; the phone fills them in. */
export function applyNudges(opts: { on: boolean; minutes: number; packages: string[] }): void {
  if (!nudgesSupported) return;
  if (!opts.on) {
    if (NoRotUsage.isWatching()) NoRotUsage.stopWatching();
    return;
  }
  const keep = { app: '{app}', minutes: '{minutes}' };
  NoRotUsage.startWatching({
    packages: opts.packages,
    thresholdMinutes: opts.minutes,
    title: translate('nudge.notifTitle'),
    body: translate('nudge.notifBody', keep),
    channelName: translate('nudge.channel'),
    serviceTitle: translate('nudge.watchTitle'),
    serviceBody: translate('nudge.watchBody'),
    serviceChannelName: translate('nudge.watchChannel'),
  });
}

/** Shows the break notification right now (uses the first chosen app's name, or the app's own name). */
export async function sendTestNudge(packages: string[]): Promise<void> {
  const apps = await installedApps();
  const first = apps.find((a) => packages.includes(a.packageName));
  NoRotUsage.showTestNudge(first?.label ?? Constants.expoConfig?.name ?? 'NoRot');
}
