# NoRot - language learning app (v1: German)

Working title **NoRot** (change it in `mobile/app.config.ts` and `backend/.env`).

```
Language apps/
├── backend/   Node.js + Fastify + PostgreSQL API, content, legal pages, purchase webhook
├── mobile/    React Native + Expo (TypeScript) app for Android + iOS
└── docs/      Store release checklist, privacy declarations, monetization setup, store listing text
```

## What v1 does

1. Onboarding: **(1) primary language** (defaults to the phone language) -> **(2) language to learn**, chosen from the language packs that exist on the server, never including the primary language -> **(3) level and 10 / 20 / 30 words per day** -> the app downloads the **language pack: one single file with the whole course** (all levels, all words, all example sentences). Languages can be changed later in Settings.
2. Daily lesson: each new word with the German explanation, the explanation in the user's language, pronunciation (text-to-speech) and **6 example sentences, one per level A1, A2, B1, B2, C1, C2** (each with a translation). Every word in an example can be tapped: its card opens with meaning and examples, those words can be tapped too (no depth limit), and Back returns to the lesson card.
3. After the last word the words are added to the **week collection** (ISO week). Weeks can be reviewed and replayed any time. The daily goal is no limit: **Continue: 10 / 20 / 30 more words** starts the next batch right away, as often as the user wants.
4. **Flashcards**: first choose the card type (**just words** = pick the word for a meaning, **sentences** = fill the gap in a sentence), the words (this week, last week, all) and the level. For words it is the level of the word, for sentences the level of the example sentence, so C2 sentences make even A1 words hard. Logic: `mobile/src/lib/deck.ts` (tested).
5. **Watch with subtitles** (portrait: video edge-to-edge at the top; landscape: full screen with normal white subtitles; tapping a word opens a popup at the right corner and pauses, tapping the screen again closes it and plays): pick a video (and optionally its subtitle file - select both together) from the phone. The app checks the video: **built-in subtitle tracks are detected**, and when there are none (or only built-in ones, which cannot be tapped) it **recommends adding a subtitle file**. Supported text formats: **SRT, WebVTT, ASS/SSA, MicroDVD (.sub), SBV, TTML/DFXP and SAMI** (format detected from the content; UTF-8, UTF-16 and Latin-1 encodings). Every subtitle word is tappable (course words are purple); a tap pauses the video and opens the word card in a panel (below the video on phones, at the side on tablets/landscape). Forms like "Häuser" or "ging" map to their dictionary word via the pack's forms list. Includes a ±0.5 s subtitle sync control. Everything stays on the device.
6. **Level progress**: the Home screen shows how close you are to finishing the current level (A1 -> A2, then A2 -> B1 ...) with a percentage and a bar.
7. **My cards**: make your own cards (word, meaning, example sentence, picture from the gallery), search them, edit/delete them and play them in the flashcard game. They stay on the phone.
8. **The whole app speaks the user's primary language**: interface texts are served by the backend (`GET /v1/strings/<lang>`, files in `backend/src/i18n/`), cached on the phone, and switch live while choosing the language in the onboarding. 9 languages today (en, es, fr, pt, it, tr, ru, ar, hi); a new language or a corrected word needs no app update.
9. Free users get a full-screen **ad after every 10 new words**. A **one-time Premium purchase** removes ads. Buying has two steps: an account (e-mail + password, `mobile/src/app/account.tsx`), then the payment in the store's own window (not connected yet, see `docs/MONETIZATION_SETUP.md`). The app never asks for card numbers. Everything else works without an account.
10. Offline-first: the pack is stored in SQLite on the phone, so lessons, weeks and games work without internet; progress is backed up to the server. On every start the app checks (one tiny request) whether the server has a newer pack and updates it silently.
11. Store requirements built in: privacy policy / terms / account-deletion / support pages, in-app account deletion, restore purchases, ad consent (Google UMP) + iOS App Tracking Transparency, privacy manifest settings.

12. **Focus nudges (Android)**: *Settings -> Focus*. The user switches on "Warn me when I scroll too long", grants Android's **Usage access** (system screen) and the notification permission, picks the apps to watch (social / video apps are suggested) and the minutes (5-180, set by the user). A small foreground service (native Expo module `mobile/modules/norot-usage`, Kotlin) checks which app is in front every 15 s; after the chosen minutes in the chosen apps it shows a "time for a break" notification. A 2-minute break away from those apps resets the count. Nothing is stored or sent. iOS cannot do this (it needs Apple's Screen Time / FamilyControls entitlement), so the section is hidden there.
13. **Blocker (Android)**: *Settings -> Blocker*. The user adds sites or single sections to block: quick picks (Instagram Reels, YouTube Shorts, Facebook Reels, TikTok, whole Instagram / YouTube / Facebook / X) or any address they paste, e.g. `https://www.instagram.com/reels/...` -> block only Reels, the rest of Instagram keeps working. It needs Android's **Accessibility** permission (asked with an explanation first). An Accessibility service (`BlockerService.kt` in the same native module) reads the address bar of common browsers and recognises the Reels / Shorts screens inside the Instagram / YouTube / Facebook apps; on a match it goes back (or home, for a fully blocked app) and shows a "Blocked by NoRot" screen with a "learn a few words instead" button. Matching happens on the phone only; nothing is stored or sent. Rules matching is pure TS in `mobile/src/lib/block-rules.ts` with tests.
14. **Hide pictures & videos (Android)**: *Settings -> Hide pictures & videos*. A local VPN (`MediaFilterService.kt`) that only answers DNS for the chosen apps (YouTube, Instagram, Facebook, TikTok, X, optionally all browsers) and refuses their picture / video servers (`mobile/src/lib/media-targets.ts`). YouTube keeps playing videos (only `ytimg.com` / `ggpht.com` pictures are refused); the others load text only. All other traffic bypasses the VPN. Shorts thumbnails cannot be told apart from normal thumbnails at this level (same server, encrypted paths).

15. **Pronunciation status**: *Settings -> Pronunciation* shows whether the phone has a voice for the learned language and whether the media volume is up, with a test button and a button to the phone's voice settings.

Language packs are served by `GET /v1/packs?known=<primary>` (list) and `GET /v1/packs/<language>?known=<primary>` (the single gzip file, with ETag). The backend builds each file once from the database and caches it in `backend/data/packs/` (`npm run packs:build` pre-builds them at deploy time). Adding a language = add its content, `npm run seed`, and it appears in the app's list automatically.

Multi-language ready: the database separates *language to learn* (`words.language_code`) from *explanation language* (`word_translations.ui_lang`). Adding Spanish later = add rows + a word list, no code changes (see "Adding content").

## Design
One dark design (near-black, violet glow, purple -> pink gradient hero cards, rounded cards, floating pill tab bar, Ionicons). Colours and shared components live in `mobile/src/components/ui.tsx`.

## Run it locally

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env        # already done once for you
npm run dev                 # http://localhost:3000  (embedded Postgres, auto-migrated + seeded with the German words; re-seeds automatically when the word files change)
npm test                    # API, account, content and translation tests
```
Open http://localhost:3000/privacy to see the legal pages. For a *real* Postgres: `docker compose up -d db`, then set `DATABASE_URL=postgres://lexi:lexi@localhost:5432/lexi` and `PGSSL=disable` in `.env`.

### 2. Mobile
```bash
cd mobile
npm install
cp .env.example .env        # set EXPO_PUBLIC_API_URL to http://<your PC LAN IP>:3000 for a real phone
npx expo start
```
* Core features (learning, weeks, game, settings) run in **Expo Go** if it supports SDK 58. Ads and purchases are native modules, so there they are simply skipped.
* To test ads (always Google *test* ads in dev), purchases and consent forms you need a **development build**: `npx eas-cli@latest build --profile development --platform android` (works from Windows; iOS builds also run in Expo's cloud, no Mac needed, but need an Apple Developer account).

## Make yourself Premium (testing)

Where: table **`users`**, column **`is_premium`** (boolean). It is documented in `backend/src/db/migrations/001_init.sql` and ready-to-run SQL is in **`backend/db/manual-premium.sql`**.

**Quickest way (development):** put `TEST_PREMIUM_EMAIL` and `TEST_PREMIUM_PASSWORD` in `backend/.env` (not in Git) and start the server. It creates that login as a Premium account; sign in with it under *Settings → Account → Log in*. Ignored when `NODE_ENV=production`.

Or make any account Premium:

1. In the app: **Settings → Account → tap the Account ID** to copy it.
2. Pick one:
   * **SQL** (psql / pgAdmin / DBeaver / Railway or Supabase SQL editor):
     `update users set is_premium = true, premium_source = 'manual' where id = '<ACCOUNT ID>';`
   * **Command line** (dev server may be running): `cd backend && npm run premium -- <ACCOUNT ID> on` (`off` to undo; `npm run users` lists users).
   * **HTTP**: `curl -X POST http://localhost:3000/v1/admin/users/<ACCOUNT ID>/premium -H "x-admin-token: <ADMIN_TOKEN>" -H "content-type: application/json" -d '{"premium":true}'`
3. In the app pull down on **Today** (or put the app in the background and reopen it). The "PREMIUM" badge appears and ads stop.

`premium_source = 'manual'` rows are never revoked by purchase webhooks. In production leave `ADMIN_TOKEN` empty to disable the HTTP admin endpoints.

## Accounts and security
* First start = anonymous account. `POST /v1/auth/register` adds e-mail + password to it (same id, progress, premium); `POST /v1/auth/login` signs in on another phone and takes over the progress of that phone's anonymous account.
* Passwords: salted scrypt hash (`backend/src/password.ts`), never logged or returned. Unknown e-mail and wrong password give the same answer in the same time.
* Limits: 20 logins / 15 min and 10 sign-ups / hour per address, 8 wrong passwords / 15 min per e-mail. Set `TRUST_PROXY` to the real number of proxies in front of the server, otherwise the limits see the wrong address.
* Not built yet: e-mail verification and "forgot password" (both need an address to send from).

## Adding content (more words / more languages)

* **Content is prebuilt, no AI involved.** The course lives in plain JSON files in `backend/src/seed/data/` (`de.words.json` now has **4000 words**, each with a German explanation, an English explanation and 6 sentences A1 -> C2 with translations). To add words: edit/add a JSON file, or import a spreadsheet (`npm run content:import`), then `npm run content:validate && npm run seed`. Full guide: `docs/CONTENT_GUIDE.md`.
* New language to learn (e.g. Spanish): add it to `languages.json` with `"learnable": true`, generate `es.words.json`, and add a language picker in onboarding (`LEARNING_LANG` in `mobile/src/lib/config.ts` is the only hard-coded spot).
* Sentences use the levels A1, A2, B1, B2, C1, C2 (6 sentences, one per level); the level of each sentence is just a column, so you can change this.

## Deploying

See `docs/STORE_RELEASE_CHECKLIST.md` (start there), `docs/MONETIZATION_SETUP.md`, `docs/PRIVACY_DECLARATIONS.md`, `docs/STORE_LISTING.md`.

## Known limits of this v1

* **4000 German words** are included (A1 582, A2 656, B1 1243, B2 877, C1 452, C2 190). More can be added with the content guide.
* The interface is translated into 9 languages (served by the backend, see `backend/src/i18n`); the word *explanations* are English-only until translations are added to the word files. Arabic is not mirrored right-to-left yet.
* The icon is a simple generated "N" mark (`mobile/assets/*`) - replace it with a designer's version before release.
* Legal texts are well-structured **templates** that match what the app does; have a lawyer review them for your country and company before publishing.
* Ads, purchases, consent forms and notifications were not run on a device here; the app was type-checked and bundled for Android and the backend is covered by automated tests.

## Build an installable Android APK on Windows (no Expo account)
Needs Android Studio + a **newer CMake** (Android Studio -> SDK Manager -> SDK Tools -> CMake 4.x): the CMake 3.22 that ships with the SDK cannot handle Windows' long paths.
```powershell
cd mobile
$env:ANDROID_CMAKE_VERSION = "4.1.2"          # the installed CMake version
npx expo prebuild --platform android --no-install
cd android
.\gradlew.bat assembleRelease "-PreactNativeArchitectures=arm64-v8a"
adb install -r app\build\outputs\apk\release\app-release.apk
```
With the phone on USB run `adb reverse tcp:3000 tcp:3000` and keep the backend running (the debug build talks to `localhost:3000`).
