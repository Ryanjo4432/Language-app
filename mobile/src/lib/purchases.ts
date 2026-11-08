import { Platform } from 'react-native';

// RevenueCat is native: not available in Expo Go. Loaded defensively.
let Purchases: any = null;
try {
  Purchases = require('react-native-purchases').default;
} catch {
  Purchases = null;
}

const API_KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});
const ENTITLEMENT = process.env.EXPO_PUBLIC_PREMIUM_ENTITLEMENT || 'premium';

export const purchasesConfigured = () => !!Purchases && !!API_KEY;

let configured = false;

/** Log in to RevenueCat with OUR user id so webhooks map back to users.id. */
export async function initPurchases(userId: string): Promise<void> {
  if (!purchasesConfigured()) return;
  try {
    if (!configured) {
      Purchases.configure({ apiKey: API_KEY, appUserID: userId });
      configured = true;
    } else {
      await Purchases.logIn(userId);
    }
  } catch {
    /* ignore */
  }
}

export interface PremiumOffer {
  pkg: any;
  price: string; // localized price string straight from the store, e.g. "€4.99" -> you only set the price in App Store Connect / Play Console
  title: string;
}

export async function getPremiumOffer(): Promise<PremiumOffer | null> {
  if (!purchasesConfigured()) return null;
  try {
    const offerings = await Purchases.getOfferings();
    const cur = offerings.current;
    const pkg = cur?.lifetime ?? cur?.availablePackages?.[0];
    if (!pkg) return null;
    return { pkg, price: pkg.product.priceString, title: pkg.product.title };
  } catch {
    return null;
  }
}

/** true = purchased, false = cancelled by the user. Throws on real errors. */
export async function buyPremium(offer: PremiumOffer): Promise<boolean> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(offer.pkg);
    return !!customerInfo.entitlements.active[ENTITLEMENT];
  } catch (e: any) {
    if (e?.userCancelled) return false;
    throw e;
  }
}

/** Required by Apple: lets users get Premium back on a new device / after reinstall. */
export async function restorePurchases(): Promise<boolean> {
  if (!purchasesConfigured()) return false;
  const info = await Purchases.restorePurchases();
  return !!info.entitlements.active[ENTITLEMENT];
}
