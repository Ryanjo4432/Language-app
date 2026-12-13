// "Hide pictures & videos" (Android): a VPN that stays on the phone and refuses the picture / video servers of the
// chosen apps (mobile/modules/norot-usage/.../MediaFilterService.kt). The lists live in media-targets.ts.
import { Platform } from 'react-native';
import { MediaStatus, NoRotUsage, usageSupported } from '../../modules/norot-usage';
import { mediaConfig } from './media-targets';

export * from './media-targets';

export const mediaSupported = Platform.OS === 'android' && usageSupported;

/** true = NoRot may already run the VPN. false = Android's "Connection request" dialog was opened. */
export const prepareMediaFilter = (): boolean => (mediaSupported ? NoRotUsage.prepareMediaFilter() : false);
export const isMediaFilterAllowed = (): boolean => (mediaSupported ? NoRotUsage.isMediaFilterAllowed() : false);
export const getMediaStatus = (): MediaStatus => NoRotUsage.getMediaFilterStatus();

export function applyMediaFilter(on: boolean, ids: string[], browsers: boolean): void {
  if (!mediaSupported) return;
  NoRotUsage.setMediaFilter(on, mediaConfig(ids, browsers));
}
