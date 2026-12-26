# Privacy declarations for the store forms

What the app really collects (keep this in sync with `backend/src/legal/pages.ts` whenever you add an SDK):

| Data | Where it goes | Why |
|---|---|---|
| Anonymous account id (random UUID) + login token | Our server; token in device Keychain/Keystore | Account, restore progress, premium |
| E-mail address and salted password hash (only if the user creates a login) | Our server | Sign in, link Premium to the account |
| Settings (explanation language, level, daily goal) | Our server + device | Personalisation |
| Learned words + timestamps + week | Device + our server | Weeks, games, backup |
| Purchase state, anonymous account id | RevenueCat, Apple/Google | Premium |
| IP address, request log, app version | Our server logs (30 days) | Security / debugging |
| Advertising id, IP, device info, ad interactions | Google AdMob (free users only) | Ads |

| Name of the foreground app (Android, optional "Focus" feature, needs "Usage access") | Device only - compared with the user's list, never stored or sent | Break reminder |
| Web address shown in the browser / which screen of Instagram, YouTube, Facebook is open (Android, optional "Blocker", needs "Accessibility") | Device only - compared with the user's block list, never stored or sent | Blocking sites / Reels / Shorts the user chose |
| DNS names looked up by the apps the user chose (Android, optional "Hide pictures & videos", local VPN) | Device only - compared with a fixed list of picture/video servers, never stored or sent | Hiding pictures and videos |

Not collected: name, phone, payment card, contacts, location (beyond coarse IP location processed by AdMob), photos, microphone, health data. Notification reminders are local only.

> Always re-read the question wording in the live forms. The answers below are the correct mapping for this app as shipped.

## Apple - App Privacy ("nutrition label")

Data used to **track you** (advertising identifier, via AdMob + ATT):
* **Identifiers -> Device ID** (IDFA): Third-party advertising. Used for tracking: **Yes**.

Data **linked to you** (we have an account id):
* **Identifiers -> User ID**: App functionality.
* **Contact Info -> Email Address** (optional login): App functionality.
* **Purchases -> Purchase History**: App functionality.
* **Usage Data -> Product Interaction** (learning progress): App functionality.

Data **not linked to you** (collected by AdMob for ads):
* **Usage Data -> Advertising Data**, **Product Interaction**: Third-party advertising.
* **Location -> Coarse Location** (derived from IP): Third-party advertising.
* **Diagnostics -> Performance Data / Crash Data** (if AdMob SDK reports it): Analytics / App functionality.

Other answers: tracking domains - none declared by us (SDKs ship their own privacy manifests). Privacy policy URL: `https://api.your-domain.com/privacy`.

## Google Play - Data safety

Data collected/shared (Console -> App content -> Data safety):

| Category / type | Collected | Shared | Purpose | Optional? |
|---|---|---|---|---|
| Device or other IDs -> Device or other IDs (advertising id, account id) | Yes | Yes (AdMob, RevenueCat) | Advertising or marketing; App functionality | Ads: required for free version |
| Personal info -> Email address (optional login) | Yes | No | Account management | Optional |
| App activity -> App interactions (learned words) | Yes | No | App functionality | Required |
| App info and performance -> Crash logs / Diagnostics | Yes (AdMob) | Yes | Analytics | Required |
| Financial info -> Purchase history | Yes | Yes (RevenueCat) | App functionality | Optional |
| Location -> Approximate location (IP, AdMob) | Yes | Yes | Advertising | Required for free version |

* **Data encrypted in transit:** Yes (HTTPS).
* **Users can request data deletion:** Yes -> in-app *Settings -> Delete account* and web URL `https://api.your-domain.com/delete-account`.
* **Committed to Play Families policy:** No (app is not for children).
* **Ads declaration:** contains ads = Yes. **Advertising ID:** used = Yes (Advertising).

## Content rating
Educational vocabulary app, no violence/sexual content/gambling/user-generated content. Expect Everyone / PEGI 3 / 4+. The example sentences are neutral; review generated content before release to keep it that way.

## GDPR checklist for you as the controller
* Name the controller and give a contact (done via `COMPANY_*` env).
* Sign a **Data Processing Agreement** with your hosting provider and RevenueCat (usually click-through in their dashboards).
* Keep a short **record of processing** (this file is a good start).
* Keep consent for ads via the Google CMP (already integrated), and honour deletion requests (`delete-account` page).
