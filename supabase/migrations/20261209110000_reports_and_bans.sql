-- Reports carry a chosen reason, and that reason is the priority of the queue.
-- An admin can then hide everything one account has published and freeze it,
-- so it cannot post again.
--
-- Priority (1 is first): personal information, abuse, spam, a wrong place.
-- `hidden` is not a public suggestion status, so those rows leave Community.
-- Review text and photographs grow a status of their own; the public reads
-- skip `hidden`. A frozen account is profiles.banned_at.

alter table public.profiles
  add column if not exists banned_at timestamptz;

comment on column public.profiles.banned_at is
  'Set by hide_and_ban_user. While set, this account cannot create suggestions, reviews, memories or photos.';

create or replace function public.protect_profile_ban()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.banned_at is distinct from old.banned_at
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'ban_locked' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.protect_profile_ban() from public, anon, authenticated;

drop trigger if exists profiles_protect_ban on public.profiles;
create trigger profiles_protect_ban
  before update of banned_at on public.profiles
  for each row execute function public.protect_profile_ban();

-- ─── hide ──────────────────────────────────────────────────────────────────

alter table public.place_suggestions drop constraint if exists place_suggestions_status_check;
alter table public.place_suggestions
  add constraint place_suggestions_status_check
  check (status in ('submitted', 'open', 'under_review', 'contacting_partner', 'approved', 'published',
                    'declined', 'duplicate', 'withdrawn', 'hidden'));

alter table public.place_reviews
  add column if not exists status text not null default 'visible' check (status in ('visible', 'hidden'));

alter table public.place_suggestion_photos
  add column if not exists status text not null default 'visible' check (status in ('visible', 'hidden'));

alter table public.memory_photos
  add column if not exists status text not null default 'visible' check (status in ('visible', 'hidden'));

-- Public notes skip hidden ones. The count is the visible set, not the page.
create or replace function public.place_review_feed(
  p_place_id uuid default null,
  p_before timestamptz default null,
  p_limit integer default 300
)
returns table (
  id uuid,
  place_id uuid,
  body text,
  created_at timestamptz,
  author_name text,
  mine boolean,
  total integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 300), 1), 300);
begin
  if p_place_id is not null then
    return query
    select
      r.id,
      r.place_id,
      r.body,
      r.created_at,
      case when r.show_name then nullif(btrim(pr.display_name), '') end,
      r.user_id is not distinct from auth.uid(),
      (select count(*)::integer
       from public.place_reviews c
       join public.places cp on cp.id = c.place_id
       where c.place_id = p_place_id
         and c.status = 'visible'
         and cp.status = 'published'
         and cp.kind = 'destination')
    from public.place_reviews r
    join public.places pl on pl.id = r.place_id
    left join public.profiles pr on pr.id = r.user_id
    where r.place_id = p_place_id
      and r.status = 'visible'
      and pl.status = 'published'
      and pl.kind = 'destination'
      and (p_before is null or r.created_at < p_before)
    order by r.created_at desc
    limit lim;
  else
    return query
    select
      r.id,
      r.place_id,
      r.body,
      r.created_at,
      case when r.show_name then nullif(btrim(pr.display_name), '') end,
      r.user_id is not distinct from auth.uid(),
      (select count(*)::integer
       from public.place_reviews c
       left join public.places cp on cp.id = c.place_id
       where c.status = 'visible'
         and (c.place_id is null or (cp.status = 'published' and cp.kind = 'destination')))
    from public.place_reviews r
    left join public.places pl on pl.id = r.place_id
    left join public.profiles pr on pr.id = r.user_id
    where r.status = 'visible'
      and (r.place_id is null or (pl.status = 'published' and pl.kind = 'destination'))
      and (p_before is null or r.created_at < p_before)
    order by r.created_at desc
    limit lim;
  end if;
end;
$$;

revoke all on function public.place_review_feed(uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.place_review_feed(uuid, timestamptz, integer) to anon, authenticated, service_role;

create or replace function public.memory_photo_is_shared(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memory_photos ph
    join public.memories m on m.id = ph.memory_id
    where ph.storage_path = p_path
      and ph.status = 'visible'
      and m.visibility = 'public'
  );
$$;

create or replace function public.shared_memory_photos(p_place_id uuid)
returns table (
  id uuid,
  memory_id uuid,
  storage_path text,
  width integer,
  height integer,
  "position" smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select ph.id, ph.memory_id, ph.storage_path, ph.width, ph.height, ph.position
  from public.memory_photos ph
  join public.memories m on m.id = ph.memory_id
  where m.place_id = p_place_id
    and m.visibility = 'public'
    and ph.status = 'visible'
    and split_part(ph.storage_path, '/', 1) <> m.user_id::text
    and not exists (
      select 1 from public.profiles p
      where p.id::text = split_part(ph.storage_path, '/', 1)
    )
  order by m.created_at, ph.position;
$$;

revoke all on function public.memory_photo_is_shared(text) from public, anon, authenticated, service_role;
revoke all on function public.shared_memory_photos(uuid) from public, anon, authenticated, service_role;
grant execute on function public.memory_photo_is_shared(text) to anon, authenticated, service_role;
grant execute on function public.shared_memory_photos(uuid) to anon, authenticated, service_role;

create or replace function public.place_public_memories(p_place_id uuid)
returns table (
  id uuid,
  author text,
  note text,
  idea text,
  remembered_on date,
  date_precision text,
  created_at timestamptz,
  photos jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, p.display_name, m.note, m.idea, m.remembered_on, m.date_precision, m.created_at,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', ph.id, 'storage_path', ph.storage_path, 'width', ph.width, 'height', ph.height, 'position', ph.position)
                  order by ph.position)
           from public.memory_photos ph
           where ph.memory_id = m.id
             and ph.status = 'visible'
             and split_part(ph.storage_path, '/', 1) <> m.user_id::text
             and not exists (select 1 from public.profiles pr where pr.id::text = split_part(ph.storage_path, '/', 1))
         ), '[]'::jsonb)
  from public.memories m
  left join public.profiles p on p.id = m.user_id
  where m.place_id = p_place_id
    and m.visibility = 'public'
    and m.shows_words
    and (nullif(btrim(coalesce(m.note, '')), '') is not null
         or nullif(btrim(coalesce(m.idea, '')), '') is not null
         or exists (
           select 1 from public.memory_photos ph
           where ph.memory_id = m.id and ph.status = 'visible'
         ))
  order by m.created_at desc
  limit 50
$$;

revoke all on function public.place_public_memories(uuid) from public;
grant execute on function public.place_public_memories(uuid) to anon, authenticated, service_role;

-- A frozen account cannot start a new post. Staff (no auth.uid) are not blocked.
create or replace function public.reject_banned_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.banned_at is not null
  ) then
    raise exception 'account_banned' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.reject_banned_author() from public, anon, authenticated;

create trigger place_suggestions_reject_banned
  before insert on public.place_suggestions
  for each row execute function public.reject_banned_author();

create trigger place_reviews_reject_banned
  before insert on public.place_reviews
  for each row execute function public.reject_banned_author();

create trigger place_suggestion_photos_reject_banned
  before insert on public.place_suggestion_photos
  for each row execute function public.reject_banned_author();

create trigger memories_reject_banned
  before insert on public.memories
  for each row execute function public.reject_banned_author();

create trigger memory_photos_reject_banned
  before insert on public.memory_photos
  for each row execute function public.reject_banned_author();

-- ─── reports ───────────────────────────────────────────────────────────────

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_kind text not null check (target_kind in ('suggestion', 'review')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'abuse', 'personal_info', 'wrong_place')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_kind, target_id)
);

create index content_reports_target_idx on public.content_reports (target_kind, target_id);
create index content_reports_created_idx on public.content_reports (created_at desc);

alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated, service_role;
grant select, insert, update, delete on public.content_reports to service_role;

comment on table public.content_reports is
  'One report per person per suggestion or review. reason orders the admin queue.';

-- 1 is handled first.
create or replace function public.report_priority(p_reason text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'personal_info' then 1
    when 'abuse' then 2
    when 'spam' then 3
    when 'wrong_place' then 4
    else 9
  end;
$$;

revoke all on function public.report_priority(text) from public, anon, authenticated;

create or replace function public.report_content(p_kind text, p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if p_kind not in ('suggestion', 'review') or p_reason not in ('spam', 'abuse', 'personal_info', 'wrong_place') then
    raise exception 'bad_report' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.banned_at is not null) then
    raise exception 'account_banned' using errcode = '42501';
  end if;

  if p_kind = 'suggestion' then
    select s.user_id into v_owner
    from public.place_suggestions s
    where s.id = p_id and public.is_public_suggestion_status(s.status);
  else
    select r.user_id into v_owner
    from public.place_reviews r
    where r.id = p_id and r.status = 'visible';
  end if;
  if v_owner is null then
    raise exception 'not_public' using errcode = 'P0002';
  end if;
  if v_owner = auth.uid() then
    raise exception 'own_content' using errcode = '42501';
  end if;

  if (
    select count(*) from public.content_reports c
    where c.reporter_id = auth.uid() and c.created_at > now() - interval '1 day'
  ) >= 30
  and not exists (
    select 1 from public.content_reports c
    where c.reporter_id = auth.uid() and c.target_kind = p_kind and c.target_id = p_id
  ) then
    raise exception 'rate_limited' using errcode = 'PT429';
  end if;

  insert into public.content_reports (reporter_id, target_kind, target_id, reason)
  values (auth.uid(), p_kind, p_id, p_reason)
  on conflict (reporter_id, target_kind, target_id)
  do update set reason = excluded.reason, created_at = now();
end;
$$;

revoke all on function public.report_content(text, uuid, text) from public, anon;
grant execute on function public.report_content(text, uuid, text) to authenticated;

-- One row per reported suggestion or review, most urgent reason first.
create or replace function public.admin_reports()
returns table (
  target_kind text,
  target_id uuid,
  user_id uuid,
  label text,
  top_reason text,
  priority integer,
  report_count integer,
  latest_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.target_kind, g.target_id, g.user_id, g.label, g.top_reason, g.priority, g.report_count, g.latest_at
  from (
    select
      r.target_kind,
      r.target_id,
      coalesce(s.user_id, rv.user_id) as user_id,
      coalesce(s.name, left(rv.body, 80)) as label,
      (array_agg(r.reason order by public.report_priority(r.reason), r.created_at desc))[1] as top_reason,
      min(public.report_priority(r.reason)) as priority,
      count(*)::integer as report_count,
      max(r.created_at) as latest_at
    from public.content_reports r
    left join public.place_suggestions s on r.target_kind = 'suggestion' and s.id = r.target_id
    left join public.place_reviews rv on r.target_kind = 'review' and rv.id = r.target_id
    where public.is_admin()
    group by r.target_kind, r.target_id, coalesce(s.user_id, rv.user_id), coalesce(s.name, left(rv.body, 80))
  ) g
  join public.profiles author on author.id = g.user_id
  where author.banned_at is null
  order by g.priority, g.report_count desc, g.latest_at desc
  limit 100;
$$;

revoke all on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated;

-- Hide every suggestion, review and photograph of one account, and freeze it.
create or replace function public.hide_and_ban_user(p_user_id uuid)
returns table (
  suggestions integer,
  reviews integer,
  suggestion_photos integer,
  memory_photos integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  n_suggestions integer := 0;
  n_reviews integer := 0;
  n_suggestion_photos integer := 0;
  n_memory_photos integer := 0;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_ban_self' using errcode = '42501';
  end if;

  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_role = 'admin' then
    raise exception 'cannot_ban_admin' using errcode = '42501';
  end if;

  update public.profiles set banned_at = now() where id = p_user_id;

  update public.place_suggestions
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_suggestions = row_count;

  update public.place_reviews
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_reviews = row_count;

  -- public_path is what Community links. Clearing it takes the picture down
  -- even if a copy remains in the public bucket.
  update public.place_suggestion_photos
  set status = 'hidden', public_path = null
  where user_id = p_user_id and (status is distinct from 'hidden' or public_path is not null);
  get diagnostics n_suggestion_photos = row_count;

  update public.memory_photos
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_memory_photos = row_count;

  return query select n_suggestions, n_reviews, n_suggestion_photos, n_memory_photos;
end;
$$;

revoke all on function public.hide_and_ban_user(uuid) from public, anon;
grant execute on function public.hide_and_ban_user(uuid) to authenticated;
