-- ============================================================
--  CONTENT  (language-agnostic: add any language by adding rows)
-- ============================================================
create table languages (
  code         text primary key,                 -- ISO 639-1: 'de', 'en', 'es', ...
  name         text not null,                    -- English name
  native_name  text not null,
  learnable    boolean not null default false,   -- can be selected as a language to LEARN
  ui_supported boolean not null default true     -- can be used as the user's explanation language
);

create table words (
  id            serial primary key,
  language_code text not null references languages(code),
  lemma         text not null,
  article       text,                            -- 'der' / 'die' / 'das' (null for other languages)
  pos           text not null,                   -- noun, verb, adjective, ...
  cefr_level    text not null check (cefr_level in ('A1','A2','B1','B2','C1','C2')),
  rank          integer not null,                -- global learning order inside the language
  definition    text not null,                   -- explanation IN the learned language
  unique (language_code, lemma, pos)
);
create index words_lang_level_rank on words (language_code, cefr_level, rank);

create table word_translations (
  word_id     integer not null references words(id) on delete cascade,
  ui_lang     text not null references languages(code),
  translation text not null,
  definition  text not null,                     -- explanation in the user's own language
  primary key (word_id, ui_lang)
);

create table sentences (
  id         serial primary key,
  word_id    integer not null references words(id) on delete cascade,
  position   smallint not null,
  cefr_level text not null check (cefr_level in ('A1','A2','B1','B2','C1','C2')),
  text       text not null,
  unique (word_id, position)
);

create table sentence_translations (
  sentence_id integer not null references sentences(id) on delete cascade,
  ui_lang     text not null references languages(code),
  text        text not null,
  primary key (sentence_id, ui_lang)
);

create table content_meta (
  key   text primary key,
  value text not null
);

-- ============================================================
--  USERS
-- ============================================================
create table users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique,                -- optional, only set manually / future login
  -- >>> PREMIUM FLAG: set to true to make a user premium (no ads). See backend/db/manual-premium.sql
  is_premium         boolean not null default false,
  premium_source     text,                       -- 'revenuecat' | 'manual'
  premium_updated_at timestamptz,
  ui_lang            text not null default 'en',
  learning_lang      text not null default 'de',
  start_level        text not null default 'A1' check (start_level in ('A1','A2','B1','B2','C1','C2')),
  daily_goal         smallint not null default 10 check (daily_goal in (10,20,30)),
  created_at         timestamptz not null default now(),
  last_seen_at       timestamptz not null default now()
);

create table learned_words (
  user_id    uuid not null references users(id) on delete cascade,
  word_id    integer not null references words(id) on delete cascade,
  learned_at timestamptz not null,
  week_key   text not null,                      -- ISO week, e.g. '2026-W45'
  primary key (user_id, word_id)
);
create index learned_words_user_week on learned_words (user_id, week_key);

-- Audit trail of purchase webhooks (kept after account deletion, detached from the user)
create table billing_events (
  id         serial primary key,
  user_id    uuid references users(id) on delete set null,
  provider   text not null,
  event_type text not null,
  payload    jsonb not null,
  created_at timestamptz not null default now()
);
