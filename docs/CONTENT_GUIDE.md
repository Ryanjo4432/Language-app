# Content guide - the prebuilt word packages

All learning content is **prebuilt and written by you / your editors**. Nothing is generated at runtime and no AI service is used. The app only downloads the finished package from your backend.

```
word files (JSON)  --seed-->  database  --build-->  ONE pack file per language  --download-->  phone (SQLite, offline)
backend/src/seed/data/                          backend/data/packs/de.en.<version>.json.gz
```

## What is in the package today
`backend/src/seed/data/de.words.json`: **4000 German words** (A1 x582, A2 x656, B1 x1243, B2 x877, C1 x452, C2 x190). Every word has:
* the word, article (nouns), part of speech, CEFR level,
* the **explanation in German**,
* the **translation + explanation in English** (more explanation languages can be added the same way),
* **6 example sentences**, levels A1, A2, B1, B2, C1, C2 (in this order), each with its translation.

Thirty words means all three daily goals (10 / 20 / 30) can be tested.

## Adding or editing words

### Option A - edit the JSON
Copy an existing entry in `de.words.json`:
```json
{
  "lemma": "Buch", "article": "das", "pos": "noun", "level": "A1",
  "definition": "Viele Seiten mit Text, die man liest.",
  "tr": { "en": ["book", "Many pages with text that you read."] },
  "s": [
    ["A1", "Ich lese ein Buch.", { "en": "I am reading a book." }],
    ["A2", "...", { "en": "..." }], ["B1", "...", { "en": "..." }],
    ["B2", "...", { "en": "..." }], ["C1", "...", { "en": "..." }],
    ["C2", "...", { "en": "..." }]
  ]
}
```
The **order in the file is the learning order inside a level**; the app always teaches A1 first, then A2, and so on (or starts at the level the user picked).

### Option B - spreadsheet (best for hundreds / thousands of words)
1. Make a sheet with these columns (names must match, order is free):
   `lemma, article, pos, level, definition, translation_en, explanation_en, s1_level, s1_text, s1_en, ... s6_level, s6_text, s6_en`
   Another explanation language = two more columns for the word (`translation_es`, `explanation_es`) and one per sentence (`s1_es` ... `s6_es`).
2. Export as **CSV UTF-8** (Excel: Save as -> *CSV UTF-8*; Google Sheets: File -> Download -> CSV).
3. `cd backend && npm run content:import -- path/to/words.csv --lang de` -> writes `src/seed/data/de.imported.words.json`.

Imported and hand-written files are merged; if the same word (lemma + part of speech) is in several files, the first file wins and extra explanation languages from the others are added.

## Check, load, publish
```bash
cd backend
npm run content:validate     # errors stop you: missing article, not exactly 6 sentences A1-C2 in order, missing translation, wrong level...
npm run content:stats        # words per level and per explanation language
npm run seed                 # loads the files into the database (safe to repeat)
npm run packs:build          # (optional) builds the single download files now; otherwise built on the first request
```
Seeding changes the content version, so installed apps download the new pack the next time they start (silently, in the background).

In production run `NODE_ENV=production DATABASE_URL=... npm run seed` against the production database after each content change.

## Adding a new language to learn (e.g. Spanish)
1. In `src/seed/data/languages.json` add `{ "code": "es", "name": "Spanish", "nativeName": "Español", "learnable": true, "uiSupported": true }`.
2. Create `es.words.json` (or import a CSV with `--lang es`); for Spanish the `article` column is empty (articles are only checked for German).
3. `npm run content:validate && npm run seed`. The new language shows up in the app's "Which language do you want to learn?" list automatically (never for people whose primary language is Spanish).

## Explanation languages
A user chooses their primary language first. If a pack has no translations in that language yet, the server serves English explanations and the app says so on the language card. To support, say, Spanish speakers fully, add `es` to `tr` (and each sentence's translations) for the words.

## Quality checklist
* Read the whole file once; check umlauts / ß (files are UTF-8).
* Sentences should really be at their level (A1 = very short and simple, C2 = elaborate).
* The same lemma may appear only once per part of speech.
* Keep sentence content neutral (the app is rated for everyone).

## Inflected forms (for the video-subtitle feature)
Subtitles contain inflected words ("ging", "Häuser", "gesehen"); the course stores dictionary forms. The file `de.forms.json` maps each word to its forms, so a tap on "Häuser" opens the card of *das Haus*:
```json
{ "language": "de", "forms": { "Haus|noun": ["Hauses", "Häuser", "Häusern"], "gehen|verb": ["gehe", "gehst", "ging", "gegangen"] } }
```
* The key is `lemma|pos`, exactly as in the word file. The lemma itself is added automatically; matching ignores upper/lower case.
* The 30 starter words already have their forms.
* Spreadsheet import: a CSV with the columns `lemma,pos,forms` (forms separated by `|`) -> `npm run content:import -- forms.csv --lang de` writes `de.imported.forms.json`.
* `npm run content:validate` reports forms that point at unknown words, forms that belong to two words, and words without a forms entry.
* Words without forms still work for their exact dictionary form. For full coverage of real films you will want complete forms for every word (a German inflection list you are licensed to use is the usual source).
* The forms travel inside the language pack, so the lookup works offline.

## Supported subtitle formats (video feature)
SRT, WebVTT, ASS/SSA, MicroDVD (.sub), SBV, TTML/DFXP, SAMI. Picture-based subtitles (VobSub, PGS) are not supported. A sample file for testing: `docs/sample-subtitles.de.srt`.

## Interface translations (the app's own texts)
The app's buttons, titles and messages are NOT hard-coded: `backend/src/i18n/en.json` is the source (one flat file of keys like `"home.today": "Today"`), and `es.json`, `fr.json` ... hold the translations. The app downloads the file of the user's primary language (`GET /v1/strings/<code>`) and caches it.
* **Fix a word / improve a translation:** edit the JSON file, redeploy the backend. Phones pick it up on the next start. No app release.
* **New interface language:** copy `en.json` to `<code>.json` (e.g. `nl.json`), translate the values (keep the `{placeholders}`), add the language to `src/seed/data/languages.json` with `"uiSupported": true`, then `npm run seed`. `npm test` fails if a file has missing keys or broken placeholders. Missing keys fall back to English.
* **New text in the app:** add the key to `backend/src/i18n/en.json`, copy that file to `mobile/src/i18n/en.json` (a test checks both are identical), use `t('your.key')`. TypeScript rejects unknown keys.
* Right-to-left languages (Arabic) show their text correctly, but the screen layout is not mirrored yet.
