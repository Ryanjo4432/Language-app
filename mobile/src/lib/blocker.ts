// Block list for sites, Reels and Shorts (Android). The matching runs in the native accessibility service
// (mobile/modules/norot-usage/.../BlockerService.kt); the rule helpers live in block-rules.ts.
import { Platform } from 'react-native';
import { NoRotUsage, usageSupported } from '../../modules/norot-usage';
import type { BlockRule } from './block-rules';

export * from './block-rules';

export const blockerSupported = Platform.OS === 'android' && usageSupported;

export const isBlockerEnabled = (): boolean => (blockerSupported ? NoRotUsage.isBlockerEnabled() : false);
export const openAccessibilitySettings = (): void => NoRotUsage.openAccessibilitySettings();

export function applyBlockRules(on: boolean, rules: BlockRule[]): void {
  if (!blockerSupported) return;
  NoRotUsage.setBlockRules(on, rules.map((r) => ({ host: r.host, path: r.path, exact: r.exact })));
}
