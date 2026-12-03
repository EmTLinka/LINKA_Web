-- Translations of public, user-written text (DeepL), kept so each text is
-- translated into each language once.
--
-- Written and read only by the translate Edge Function, with the service
-- role: no client policy, so a browser can neither read nor write here.
-- The function translates only text that is public already — a suggestion's
-- public reason, the words of a memory shown on its place — never text a
-- browser sends. source_hash ties a row to the exact text it translated;
-- when the text changes, a new row is written for it.

create table if not exists public.translations (
  kind text not null check (kind in ('suggestion', 'memory')),
  source_id uuid not null,
  field text not null check (field in ('reason', 'note', 'idea')),
  target text not null check (target in ('ja', 'en', 'zh-Hans')),
  source_hash text not null,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (kind, source_id, field, target, source_hash)
);

alter table public.translations enable row level security;
revoke all on public.translations from anon, authenticated;
grant select, insert, delete on public.translations to service_role;

comment on table public.translations is
  'DeepL translations of public user text, by the translate Edge Function only.';
