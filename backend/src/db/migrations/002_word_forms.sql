-- Inflected forms of every word ("ging", "Häuser", ...). Used by the video-subtitle feature:
-- the app looks up the tapped subtitle word here to find the dictionary entry.
create table word_forms (
  word_id integer not null references words(id) on delete cascade,
  form    text not null,           -- lower case
  primary key (word_id, form)
);
create index word_forms_form on word_forms (form);
