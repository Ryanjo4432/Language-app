import { requireOptionalNativeModule } from 'expo';

export interface LaunchableApp {
  packageName: string;
  label: string;
}

export interface WatchOptions {
  packages: string[];
  thresholdMinutes: number;
  /** notification texts; {app} and {minutes} are filled in on the phone */
  title: string;
  body: string;
  channelName: string;
  serviceTitle: string;
  serviceBody: string;
  serviceChannelName: string;
}

export interface WatchStatus {
  /** the background check ran within the last minute */
  running: boolean;
  /** seconds counted towards the next nudge */
  usedSeconds: number;
  /** a watched app was in front at the last check */
  watchedNow: boolean;
}

export interface NativeBlockRule {
  host: string;
  path: string;
  exact: boolean;
}

export interface MediaStatus {
  running: boolean;
  /** picture / video look-ups refused since the filter started */
  blocked: number;
}

export interface NativeAudioStatus {
  voice: 'installed' | 'online' | 'missing' | 'none';
  /** media volume, 0-100 */
  volume: number;
}

interface Native {
  getAudioStatus(languageTag: string): Promise<NativeAudioStatus>;
  speak(text: string, languageTag: string): Promise<NativeAudioStatus & { started: boolean }>;
  prepareMediaFilter(): boolean;
  isMediaFilterAllowed(): boolean;
  setMediaFilter(on: boolean, o: { packages: string[]; hosts: string[] }): void;
  getMediaFilterStatus(): MediaStatus;
  getWatchStatus(): WatchStatus;
  isBlockerEnabled(): boolean;
  openAccessibilitySettings(): void;
  setBlockRules(on: boolean, rules: NativeBlockRule[]): void;
  hasUsageAccess(): boolean;
  openUsageAccessSettings(): void;
  getLaunchableApps(): Promise<LaunchableApp[]>;
  startWatching(o: WatchOptions): void;
  stopWatching(): void;
  isWatching(): boolean;
  showTestNudge(appName: string): void;
}

/** Only exists on Android (see expo-module.config.json); on iOS this is null. */
const native = requireOptionalNativeModule<Native>('NoRotUsage');

export const usageSupported = native != null;

export const NoRotUsage = {
  /** null where the module does not exist (iOS) */
  speak: (text: string, languageTag: string): Promise<(NativeAudioStatus & { started: boolean }) | null> => native?.speak(text, languageTag) ?? Promise.resolve(null),
  getAudioStatus: (languageTag: string): Promise<NativeAudioStatus | null> => native?.getAudioStatus(languageTag) ?? Promise.resolve(null),
  hasUsageAccess: (): boolean => native?.hasUsageAccess() ?? false,
  openUsageAccessSettings: (): void => native?.openUsageAccessSettings(),
  getLaunchableApps: (): Promise<LaunchableApp[]> => native?.getLaunchableApps() ?? Promise.resolve([]),
  startWatching: (o: WatchOptions): void => native?.startWatching(o),
  stopWatching: (): void => native?.stopWatching(),
  isWatching: (): boolean => native?.isWatching() ?? false,
  showTestNudge: (appName: string): void => native?.showTestNudge(appName),
  getWatchStatus: (): WatchStatus => native?.getWatchStatus() ?? { running: false, usedSeconds: 0, watchedNow: false },
  isBlockerEnabled: (): boolean => native?.isBlockerEnabled() ?? false,
  openAccessibilitySettings: (): void => native?.openAccessibilitySettings(),
  setBlockRules: (on: boolean, rules: NativeBlockRule[]): void => native?.setBlockRules(on, rules),
  prepareMediaFilter: (): boolean => native?.prepareMediaFilter() ?? false,
  isMediaFilterAllowed: (): boolean => native?.isMediaFilterAllowed() ?? false,
  setMediaFilter: (on: boolean, o: { packages: string[]; hosts: string[] }): void => native?.setMediaFilter(on, o),
  getMediaFilterStatus: (): MediaStatus => native?.getMediaFilterStatus() ?? { running: false, blocked: 0 },
};
