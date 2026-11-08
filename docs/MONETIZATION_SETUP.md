# Monetization setup: ads after 10 words + one-time Premium

## How it works in the code

| Piece | File |
|---|---|
| "Ad after every 10 new words" rule + counter (persisted on the device) | `mobile/src/lib/ads.ts` -> `afterWordFinished()`; the value 10 is `ADS_EVERY_N_WORDS` in `mobile/src/lib/config.ts` |
| Called when the user taps *Next* on a **new** word (going back/forth does not count twice) | `mobile/src/app/learn.tsx` |
| Premium users never load or see ads | `isPremium` check in `afterWordFinished`, ads are not even started for them (`app-context.tsx`) |
| Paywall + purchase + restore | `mobile/src/app/premium.tsx`, `mobile/src/lib/purchases.ts` (RevenueCat) |
| Premium flag on the server | `users.is_premium`, updated by `POST /v1/billing/revenuecat-webhook` and `POST /v1/billing/sync` (`backend/src/routes/billing.ts`) |

**The price is not in the code.** You set it in App Store Connect / Google Play Console; the paywall shows the localized price string returned by the store (e.g. "4,99 EUR"). Change the price later without releasing a new app version.

## Ads (AdMob)

1. https://admob.google.com -> Apps -> add the Android app and the iOS app (use "not published yet" if needed).
2. Create an **Interstitial** ad unit for each app.
3. Put the ids in `mobile/eas.json` -> `build.production.env`:
   `ADMOB_ANDROID_APP_ID`, `ADMOB_IOS_APP_ID`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS`.
4. AdMob -> Privacy & messaging -> publish the GDPR message (required for EEA/UK) and the US states message.
5. Paste Google's full SKAdNetwork list into `skAdNetworkItems` in `mobile/app.config.ts` (link in the comment there).

Development builds always request **Google test ads** (`__DEV__`), so you can test safely.

## One-time Premium (RevenueCat)

1. **App Store Connect** -> your app -> Monetization -> In-App Purchases -> create **Non-Consumable**, product id `premium_lifetime`, choose the price.
2. **Google Play Console** -> Monetize -> In-app products -> create `premium_lifetime`, set the price, activate.
3. **RevenueCat** (https://www.revenuecat.com, free until a revenue threshold):
   * Create a project; add an iOS app (bundle id) and an Android app (package name) and connect the store credentials as RevenueCat guides you.
   * Products: import `premium_lifetime` for both stores.
   * **Entitlement** named `premium` (must match `PREMIUM_ENTITLEMENT`, default `premium`) -> attach the product.
   * **Offering** `default` (current) with a **Lifetime** package pointing to the product.
   * Copy the **public SDK keys** (`appl_...`, `goog_...`) into `eas.json` as `EXPO_PUBLIC_REVENUECAT_IOS_KEY` / `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
   * Integrations -> Webhooks: URL `https://api.your-domain.com/v1/billing/revenuecat-webhook`, Authorization header = a long random string that you also set as `REVENUECAT_WEBHOOK_AUTH` on the backend.
   * Project settings -> API keys -> create a **secret** key (`sk_...`) -> set as `REVENUECAT_SECRET_KEY` on the backend (used by `/v1/billing/sync` to unlock immediately after a purchase / restore).
4. The app logs in to RevenueCat with the backend `users.id`, so purchases map to the right account and webhook events update `users.is_premium`.

### Testing a purchase
* iOS: App Store Connect -> Users and Access -> Sandbox testers; buy in a development/TestFlight build.
* Android: Play Console -> Settings -> License testing; install from the Internal testing track.
* Look at `select event_type, user_id, created_at from billing_events order by id desc;`.

## Manual premium for testing (no purchase)
See the README section "Make yourself Premium" and `backend/db/manual-premium.sql`.

## Ideas for later
* Rewarded ad ("watch an ad to unlock an extra 10 words") - `RewardedAd` is in the same ads library.
* Show a banner on the Weeks screen for free users.
* Offer a yearly subscription for future features (video lessons) - RevenueCat already supports it.
