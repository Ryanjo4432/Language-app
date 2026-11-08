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

interface Native {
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
  hasUsageAccess: (): boolean => native?.hasUsageAccess() ?? false,
  openUsageAccessSettings: (): void => native?.openUsageAccessSettings(),
  getLaunchableApps: (): Promise<LaunchableApp[]> => native?.getLaunchableApps() ?? Promise.resolve([]),
  startWatching: (o: WatchOptions): void => native?.startWatching(o),
  stopWatching: (): void => native?.stopWatching(),
  isWatching: (): boolean => native?.isWatching() ?? false,
  showTestNudge: (appName: string): void => native?.showTestNudge(appName),
};
