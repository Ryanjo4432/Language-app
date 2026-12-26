# Store release checklist (App Store + Google Play)

Store rules change often - treat this as a working checklist and confirm every item against the current Apple / Google documentation while you fill in the forms.

## 0. Before you touch the stores

- [ ] Decide the **final app name** and check it is free on both stores and as a domain.
- [ ] Decide the **bundle id / package name** (e.g. `com.yourcompany.lexi`). It can never change afterwards. Set `APP_BUNDLE_ID` (EAS env in `mobile/eas.json`).
- [ ] Register a **company or individual** developer identity (Apple needs a D-U-N-S number for organisations; Google may require identity + address verification, and the address is shown publicly for paid/merchant apps).
- [ ] Buy a domain, put the **backend on HTTPS** (Railway / Render / Fly.io + managed Postgres). Set env vars from `backend/.env.example` (`NODE_ENV=production`, strong `JWT_SECRET`, `DATABASE_URL`, `COMPANY_*`, `CONTACT_EMAIL`, `PUBLIC_URL`, `REVENUECAT_*`). Leave `ADMIN_TOKEN` empty in production (or keep it secret and long).
- [ ] Turn on **automatic Postgres backups** at your host.
- [ ] Open `https://api.your-domain.com/privacy`, `/terms`, `/delete-account`, `/support` - these are the URLs you give the stores. Have a lawyer read them (company name, address, governing law, Terms section 9).
- [ ] Create a support email inbox (`CONTACT_EMAIL`) and watch it - deletion requests must be answered.
- [ ] Replace placeholder **icon (1024x1024, no transparency for iOS) and splash** in `mobile/assets/`.
- [ ] Load the real vocabulary and review quality (see README "Adding content").

## 1. Accounts

- [ ] **Apple Developer Program** (99 USD/year) - https://developer.apple.com/programs
- [ ] **Google Play Console** (25 USD one-time) - https://play.google.com/console
- [ ] **Expo / EAS** account (free tier is enough to start): `npx eas-cli@latest login`, then `npx eas-cli@latest init` in `mobile/` (fills `extra.eas.projectId`).
- [ ] **AdMob** account + **RevenueCat** account (see `MONETIZATION_SETUP.md`).
- [ ] Apple: sign the **Paid Applications agreement** and enter **bank + tax info** (needed for in-app purchases and ads income). Google: set up the **merchant/payments profile**.

## 2. Build

```bash
cd mobile
npx eas-cli@latest build --platform android --profile production   # produces an .aab
npx eas-cli@latest build --platform ios --profile production       # produces an .ipa (EAS manages certificates for you)
```
Fill the production values in `mobile/eas.json` first (API URL, AdMob ids, RevenueCat public keys, bundle id). Never put secret keys in the app.

## 3. Apple App Store Connect

- [ ] New App: name, primary language, bundle id, SKU.
- [ ] **Privacy Policy URL** = `/privacy` page. **Support URL** = `/support`.
- [ ] **App Privacy** questionnaire - answers in `PRIVACY_DECLARATIONS.md`.
- [ ] **Age rating** questionnaire (no objectionable content -> 4+; set AdMob max ad content rating to match, e.g. "PG"/"T").
- [ ] **In-App Purchase**: non-consumable `premium_lifetime`, price, display name, description, review screenshot (screenshot of the paywall).
- [ ] Screenshots: 6.9" iPhone set (required). (iPad screenshots are only needed if you set `supportsTablet: true`.)
- [ ] Description, keywords, promo text (see `STORE_LISTING.md`), category *Education*.
- [ ] **Export compliance**: already declared (`ITSAppUsesNonExemptEncryption = false`).
- [ ] **App Tracking Transparency** text is in the build (`NSUserTrackingUsageDescription`). In App Privacy answer "Yes, we track" for the advertising identifier.
- [ ] **Decide before review:** Premium asks for an account before the payment. Apple often rejects a required sign-up when the purchase is not tied to account features (5.1.1(v)). If it is rejected, let iPhone users skip step 1 in `mobile/src/app/premium.tsx`.
- [ ] Review notes: "No login needed for learning - anonymous account. Premium can be tested with the sandbox account. Ads are shown after 10 new words for free users."
- [ ] Submit with `npx eas-cli@latest submit --platform ios`, or upload the .ipa via Transporter. First review typically takes 1-3 days.
- [ ] Built-in compliance: account deletion in app (Settings -> Delete account) satisfies guideline 5.1.1(v); Restore purchases button exists (3.1.1).

## 4. Google Play Console

- [ ] Create app (free app; "contains ads" = **Yes**; "in-app purchases" = Yes).
- [ ] **App content** section - complete all of: Privacy policy URL, **Ads** declaration, **App access** (no login required for learning; give the reviewers a test login for Premium), **Content rating** (IARC questionnaire), **Target audience** (choose 13+ / 18+, *not* children - otherwise the Families policy applies and AdMob rules get much stricter), **Data safety** (answers in `PRIVACY_DECLARATIONS.md`, including the **account deletion URL** = `/delete-account`), **Advertising ID** declaration (Yes - used for advertising), News/Government/Financial/Health = No.
- [ ] **Store listing**: title (30 chars), short description (80), full description (4000), app icon 512x512, feature graphic 1024x500, at least 2 phone screenshots.
- [ ] **In-app product**: one-time product `premium_lifetime` (Monetize -> Products -> In-app products), set price, activate.
- [ ] Upload the .aab (EAS submit or manual) to **Internal testing** first, add yourself as tester, test a purchase with a *license tester* account.
- [ ] New personal developer accounts must run a **closed test with a minimum number of testers (currently 12) for 14 continuous days** before they can apply for production - verify the current requirement in the Console and start this early. Organisation accounts are exempt.
- [ ] Promote to **Production** with a staged rollout (e.g. 20%).
- [ ] Play App Signing is on by default - keep the upload key (EAS stores it).

## 5. AdMob

- [ ] Create the iOS and Android apps in AdMob, create one **Interstitial** ad unit per platform, copy the ids into `eas.json` (the `ca-app-pub-...~...` app ids and `ca-app-pub-.../...` unit ids).
- [ ] **Privacy & messaging**: create and *publish* a **GDPR message** (Google-certified CMP / UMP) and a US-state-regulations message. Without a published message the consent form never shows and EEA/UK traffic will not serve ads.
- [ ] Set **max ad content rating** and block sensitive categories.
- [ ] After the app is live on a store: link the app in AdMob and add `app-ads.txt` to your developer website domain (the one in the store listing).
- [ ] NEVER tap your own real ads. The app already uses Google test ads in development (`__DEV__`).

## 6. RevenueCat (purchases)

See `MONETIZATION_SETUP.md`. After the first real purchase in the sandbox, check `select * from billing_events order by id desc` to verify the webhook reached your backend.

## 7. After launch

- [ ] Monitor: crash reports (App Store Connect / Play Console vitals), backend logs, billing_events.
- [ ] Answer reviews and support mail; keep Privacy Policy / Data Safety / App Privacy in sync whenever you add an SDK (analytics, login, etc.).
- [ ] Back up the database and test a restore once.

## 9. Focus nudges (Android "Usage access" + foreground service) - extra review items

The Focus feature uses `PACKAGE_USAGE_STATS`, a foreground service of type `specialUse` and `RECEIVE_BOOT_COMPLETED`. Google Play looks closely at these - check the CURRENT policy text before submitting:
- [ ] Play Console -> App content: answer the **sensitive permissions / foreground service** declarations. Describe the core feature: "warns the user, at their request, after the minutes they chose in the apps they chose". Say clearly that the foreground app name is processed on the device only and never stored or sent.
- [ ] Foreground service type **special use**: Console asks for a description and usually a short **demo video** of the feature (Settings -> Focus -> switch on -> notification appears). The text is also in `mobile/modules/norot-usage/android/src/main/AndroidManifest.xml`.
- [ ] The Privacy Policy (`/privacy`, already updated) and the Data safety form must match: the app name of the open app is not collected/shared.
- [ ] The permission is asked with a clear explanation first (done in the app: "Allow usage access"), never silently.
- [ ] The app does not request `QUERY_ALL_PACKAGES` (it uses a launcher `<queries>` entry instead) - keep it that way.
- [ ] iOS: not available (Apple's Screen Time API needs a special entitlement and a different design). The section is hidden on iOS; do not mention it in the iOS listing.

## 10. Blocker (Android AccessibilityService) - extra review items

Google Play is strict about the Accessibility API. Check the CURRENT policy before submitting:
- [ ] Play Console -> App content -> **Accessibility API** declaration: describe the feature ("blocks websites and Reels/Shorts that the user chose, to reduce distraction") and upload the required demo video.
- [ ] `isAccessibilityTool="false"` stays in `norot_accessibility.xml` (NoRot is not an accessibility tool).
- [ ] **Prominent disclosure** before sending the user to Accessibility settings (done in the app: an explanation dialog that the user must accept).
- [ ] Privacy Policy and Data safety form: web addresses / screens are checked on the device only, never stored or sent.
- [ ] Android 13+ sideloaded installs need "Allow restricted settings" before Accessibility can be switched on (Play Store installs do not); the in-app hint explains this.
