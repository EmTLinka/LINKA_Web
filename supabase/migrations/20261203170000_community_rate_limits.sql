-- The suggestion trigger already calls community_rate_limit(). That function
-- reads this table and writes the action log. Where the function exists and
-- the tables do not, every suggestion insert fails before the row is stored.

create table if not exists public.community_rate_limits (
  action text not null check (action in ('suggestion_submit', 'suggestion_support', 'suggestion_photo')),
  window_length interval not null check (window_length > interval '0'),
  max_count integer not null check (max_count >= 0),
  primary key (action, window_length)
);

insert into public.community_rate_limits (action, window_length, max_count) values
  ('suggestion_submit',  interval '1 day',   3),
  ('suggestion_submit',  interval '30 days', 10),
  ('suggestion_support', interval '1 hour',  30),
  ('suggestion_support', interval '1 day',   60),
  ('suggestion_photo',   interval '1 day',   20)
on conflict (action, window_length) do nothing;

create table if not exists public.community_action_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists community_action_log_user_idx
  on public.community_action_log (user_id, action, created_at desc);

alter table public.community_rate_limits enable row level security;
alter table public.community_action_log enable row level security;

revoke all on public.community_rate_limits, public.community_action_log from anon, authenticated, service_role;
grant select, insert, update, delete on public.community_rate_limits to service_role;
grant select, delete on public.community_action_log to service_role;

revoke truncate, trigger, references on public.community_rate_limits, public.community_action_log from anon, authenticated;
