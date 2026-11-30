-- ============================================================================
-- Add a memory — PENDING REVIEW. Not in supabase/migrations/, so `db push`
-- cannot apply it. On approval: move into supabase/migrations/ and apply it
-- BEFORE the app that uses it is deployed.
--
-- Adds, and drops no data:
--   1. profiles.bio
--   2. user_places          a person's own places, private to them
--   3. memories             a place may be one of those, or not yet known;
--                           review_status for anything offered to a place;
--                           share_note (whether the words are offered too)
--   4. memory_photos        at most 12 per memory, 200 per account per day
--   5. memory_ideas         "one small idea for this place", its own consent
--   6. content_reports      corrections and reports
--   7. public reads         only reviewed memories
--   8. staff functions      review queue, consented ideas, reports
--   9. place_view_counts    anonymous daily views, kept apart from visits
--
-- Existing rows: memories already shared (visibility = 'public') are marked
-- approved, so nothing visible today disappears; their words stay private
-- (share_note = false), exactly as when they were shared. One constraint is
-- dropped (memories_past_has_where): a memory may now have no place yet.
--
-- Touches nothing of visits, touch_events or record_touch(): adding a memory
-- never checks anyone in, and grants no reward.
-- ============================================================================

-- ─── 1. profiles ────────────────────────────────────────────────────────────

alter table public.profiles add column bio text check (bio is null or char_length(bio) <= 300);
grant insert (bio), update (bio) on public.profiles to authenticated;

-- ─── 2. user_places ─────────────────────────────────────────────────────────
-- A place LINKA has no page for, kept by one person for their own records.
-- The coordinates are the PLACE's, as the person marked them — never their
-- current position. Proposing it to everyone is a separate act
-- (place_suggestions); suggestion_id only remembers that it was made.

create table public.user_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  suggestion_id uuid references public.place_suggestions (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_places_coords_pair check ((latitude is null) = (longitude is null))
);

create index user_places_user_idx on public.user_places (user_id, created_at desc);

create trigger user_places_set_updated_at before update on public.user_places
  for each row execute function public.set_updated_at();

alter table public.user_places enable row level security;

create policy "Users read own places"
  on public.user_places for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users create own places"
  on public.user_places for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own places"
  on public.user_places for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (suggestion_id is null or exists (
      select 1 from public.place_suggestions s where s.id = suggestion_id and s.user_id = (select auth.uid())
    ))
  );

create policy "Users delete own places"
  on public.user_places for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.user_places from anon, authenticated;
grant select, delete on public.user_places to authenticated;
grant insert (id, name, latitude, longitude) on public.user_places to authenticated;
grant update (name, latitude, longitude, suggestion_id) on public.user_places to authenticated;
grant select, insert, update, delete on public.user_places to service_role;

-- ─── 3. memories ────────────────────────────────────────────────────────────

alter table public.memories
  add column user_place_id uuid references public.user_places (id) on delete set null,
  -- Whether a shared memory offers its words as well as its photographs.
  add column share_note boolean not null default false,
  -- Written only by staff (admin_review_memory) and the reset triggers.
  add column review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected'));

alter table public.memories disable trigger memories_set_updated_at;
update public.memories set review_status = 'approved' where visibility = 'public';
alter table public.memories enable trigger memories_set_updated_at;

-- "Place to be added later": a journal entry may have no place yet.
alter table public.memories drop constraint memories_past_has_where;
alter table public.memories
  add constraint memories_one_place check (place_id is null or user_place_id is null),
  add constraint memories_visit_no_user_place check (kind <> 'visit' or user_place_id is null);

create index memories_user_place_ref_idx on public.memories (user_place_id) where user_place_id is not null;
create index memories_shared_idx on public.memories (place_id, created_at desc) where visibility = 'public';

drop policy "Users create past journal entries" on public.memories;
create policy "Users create past journal entries"
  on public.memories for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and kind = 'past'
    and visit_id is null
    and (place_id is null or exists (select 1 from public.places p where p.id = place_id and p.status = 'published'))
    -- user_places' own RLS already hides other people's; the check says so again.
    and (user_place_id is null or exists (
      select 1 from public.user_places u where u.id = user_place_id and u.user_id = (select auth.uid())
    ))
  );

drop policy "Users update own memories" on public.memories;
create policy "Users update own memories"
  on public.memories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (cover_photo_id is null or exists (
      select 1 from public.memory_photos ph where ph.id = cover_photo_id and ph.memory_id = memories.id
    ))
    and (
      (kind = 'visit' and place_id = (select v.place_id from public.visits v where v.id = visit_id))
      or (kind = 'past'
          and (place_id is null or exists (select 1 from public.places p where p.id = place_id and p.status = 'published'))
          and (user_place_id is null or exists (
            select 1 from public.user_places u where u.id = user_place_id and u.user_id = (select auth.uid())
          )))
    )
  );

-- The client names a new memory's id, so a retried save updates the same row
-- instead of making a second one.
grant insert (id, user_place_id, share_note) on public.memories to authenticated;
grant update (user_place_id, share_note) on public.memories to authenticated;
-- review_status is deliberately in no client grant.

-- Anything newly offered, or changed while offered, is reviewed again.
create or replace function public.memory_review_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility = 'public' and (
       old.visibility is distinct from 'public'
    or new.place_id is distinct from old.place_id
    or (new.share_note and (not old.share_note or new.note is distinct from old.note))
  ) then
    new.review_status := 'pending';
  end if;
  return new;
end;
$$;
revoke execute on function public.memory_review_reset() from public, anon, authenticated;

create trigger memories_review_reset
  before update on public.memories
  for each row execute function public.memory_review_reset();

-- ─── 4. memory_photos: limits, and a new photograph is reviewed ─────────────
-- Type and size are the bucket's (image/jpeg or image/webp, at most 10 MB).

create or replace function public.memory_photo_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One upload at a time per memory, so parallel requests cannot both pass.
  perform 1 from public.memories m where m.id = new.memory_id for update;
  if (select count(*) from public.memory_photos ph where ph.memory_id = new.memory_id) >= 12 then
    raise exception 'photo_limit' using errcode = 'P0001';
  end if;
  if auth.uid() is not null and (
    select count(*) from public.memory_photos ph
    where ph.user_id = auth.uid() and ph.created_at > now() - interval '1 day'
  ) >= 200 then
    raise exception 'rate_limited' using errcode = 'PT429', detail = 'memory_photo: at most 200 per day';
  end if;
  return new;
end;
$$;
revoke execute on function public.memory_photo_limit() from public, anon, authenticated;

create trigger memory_photos_limit
  before insert on public.memory_photos
  for each row execute function public.memory_photo_limit();

create or replace function public.memory_photo_review_reset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Also when already pending: updated_at moves, so a reviewer cannot approve
  -- something they have not seen.
  update public.memories set review_status = 'pending'
  where id = new.memory_id and visibility = 'public';
  return null;
end;
$$;
revoke execute on function public.memory_photo_review_reset() from public, anon, authenticated;

create trigger memory_photos_review_reset
  after insert on public.memory_photos
  for each row execute function public.memory_photo_review_reset();

-- A photograph's name, once recorded, can never be given new bytes: otherwise
-- an author could delete an approved file and upload another under it.
create or replace function public.memory_photo_is_recorded(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.memory_photos ph where ph.storage_path = p_path);
$$;
revoke all on function public.memory_photo_is_recorded(text) from public, anon, authenticated, service_role;
grant execute on function public.memory_photo_is_recorded(text) to authenticated;

drop policy "Memory photos: owner uploads" on storage.objects;
create policy "Memory photos: owner uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'memory-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.memory_photo_folder_owned(name)
    )
    and not public.memory_photo_is_recorded(name)
  );

-- ─── 5. memory_ideas ────────────────────────────────────────────────────────
-- Its own table, so no public read of a memory can ever carry it. Sharing the
-- memory says nothing about the idea: share_consent is a separate choice.

create table public.memory_ideas (
  memory_id uuid primary key references public.memories (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  share_consent boolean not null default false,
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.memory_idea_consent_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.share_consent then
    new.consented_at := null;
  elsif tg_op = 'UPDATE' and old.share_consent then
    new.consented_at := old.consented_at;
  else
    new.consented_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger memory_ideas_consent_time
  before insert or update on public.memory_ideas
  for each row execute function public.memory_idea_consent_time();

alter table public.memory_ideas enable row level security;

create policy "Users read own ideas"
  on public.memory_ideas for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users write ideas on own memories"
  on public.memory_ideas for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.memories m where m.id = memory_id and m.user_id = (select auth.uid()))
  );

create policy "Users update own ideas"
  on public.memory_ideas for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users delete own ideas"
  on public.memory_ideas for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.memory_ideas from anon, authenticated;
grant select, delete on public.memory_ideas to authenticated;
grant insert (memory_id, body, share_consent) on public.memory_ideas to authenticated;
grant update (body, share_consent) on public.memory_ideas to authenticated;
grant select, insert, update, delete on public.memory_ideas to service_role;

-- ─── 6. content_reports ─────────────────────────────────────────────────────

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  place_id uuid references public.places (id) on delete set null,
  memory_id uuid references public.memories (id) on delete set null,
  kind text not null check (kind in ('correction', 'inappropriate', 'other')),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create index content_reports_open_idx on public.content_reports (created_at desc) where status = 'open';

alter table public.content_reports enable row level security;

-- Written by a signed-in account; read only by staff, through admin_reports().
create policy "Users file reports"
  on public.content_reports for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'open');

revoke all on public.content_reports from anon, authenticated;
grant insert (place_id, memory_id, kind, body) on public.content_reports to authenticated;
grant select, insert, update, delete on public.content_reports to service_role;

alter table public.community_rate_limits drop constraint community_rate_limits_action_check;
alter table public.community_rate_limits add constraint community_rate_limits_action_check
  check (action in ('suggestion_submit', 'suggestion_support', 'suggestion_photo', 'content_report'));
insert into public.community_rate_limits (action, window_length, max_count) values ('content_report', interval '1 day', 10);

create trigger content_reports_rate_limit
  before insert on public.content_reports
  for each row execute function public.community_rate_limit('content_report');

-- ─── 7. public reads: reviewed memories only ────────────────────────────────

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
      and m.visibility = 'public'
      and m.review_status = 'approved'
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
    and m.review_status = 'approved'
    and split_part(ph.storage_path, '/', 1) <> m.user_id::text
    and not exists (
      select 1 from public.profiles p
      where p.id::text = split_part(ph.storage_path, '/', 1)
    )
  order by m.created_at, ph.position;
$$;

-- 旅人の思い出: what a reviewed, shared memory shows on its place. No author,
-- no date, no mood, no visit, no idea; the words only if they were offered.
create or replace function public.place_traveller_memories(p_place_id uuid)
returns table (memory_id uuid, note text, photos jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,
         case when m.share_note then m.note end,
         coalesce(s.photos, '[]'::jsonb)
  from public.memories m
  join public.places pl on pl.id = m.place_id and pl.status = 'published'
  left join lateral (
    select jsonb_agg(
             jsonb_build_object('id', ph.id, 'storage_path', ph.storage_path, 'width', ph.width, 'height', ph.height, 'position', ph.position)
             order by (ph.id is distinct from m.cover_photo_id), ph.position
           ) as photos
    from public.memory_photos ph
    where ph.memory_id = m.id
      and split_part(ph.storage_path, '/', 1) <> m.user_id::text
      and not exists (select 1 from public.profiles p where p.id::text = split_part(ph.storage_path, '/', 1))
  ) s on true
  where m.place_id = p_place_id
    and m.visibility = 'public'
    and m.review_status = 'approved'
    and (s.photos is not null or (m.share_note and m.note is not null))
  order by m.created_at desc
  limit 30;
$$;

revoke all on function public.place_traveller_memories(uuid) from public, anon, authenticated, service_role;
grant execute on function public.place_traveller_memories(uuid) to anon, authenticated, service_role;

-- ─── 8. staff ───────────────────────────────────────────────────────────────
-- Each refuses anyone whose profiles.role is not 'admin'. None returns an
-- author's id, name or contact.

create or replace function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.require_admin() from public, anon, authenticated;

create or replace function public.memory_photo_is_submitted(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() and exists (
    select 1 from public.memory_photos ph
    join public.memories m on m.id = ph.memory_id
    where ph.storage_path = p_path and m.visibility = 'public'
  );
$$;
revoke all on function public.memory_photo_is_submitted(text) from public, anon, authenticated, service_role;
grant execute on function public.memory_photo_is_submitted(text) to authenticated;

-- Staff see the photographs of memories their authors submitted — no others.
create policy "Memory photos: admin reads submitted"
  on storage.objects for select to authenticated
  using (bucket_id = 'memory-photos' and public.memory_photo_is_submitted(name));

create or replace function public.admin_review_queue()
returns table (memory_id uuid, place_name text, note text, photos jsonb, submitted_at timestamptz, own boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_admin();
  return query
  select m.id,
         pl.native_name,
         case when m.share_note then m.note end,
         coalesce((select jsonb_agg(jsonb_build_object('storage_path', ph.storage_path, 'width', ph.width, 'height', ph.height) order by ph.position)
                   from public.memory_photos ph where ph.memory_id = m.id), '[]'::jsonb),
         m.updated_at,
         m.user_id = auth.uid()
  from public.memories m
  join public.places pl on pl.id = m.place_id
  where m.visibility = 'public' and m.review_status = 'pending'
  order by m.updated_at
  limit 100;
end;
$$;

-- As with place suggestions, staff do not approve their own. p_seen is the
-- submitted_at the reviewer was shown: changed since, it is refused.
create or replace function public.admin_review_memory(p_memory_id uuid, p_approve boolean, p_seen timestamptz)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.memories
  set review_status = case when p_approve then 'approved' else 'rejected' end
  where id = p_memory_id and visibility = 'public' and user_id <> auth.uid() and updated_at = p_seen;
  if not found then
    raise exception 'not_reviewable' using errcode = 'P0001';
  end if;
end;
$$;

-- Ideas whose authors agreed to have them passed on, by place. This is the
-- whole export: no account, no contact, no diary, and the day only.
create or replace function public.admin_place_ideas()
returns table (place_id uuid, place_name text, place_slug text, latitude double precision, longitude double precision, idea text, consented_on date)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_admin();
  return query
  select m.place_id,
         coalesce(pl.native_name, up.name),
         pl.slug,
         coalesce(pl.latitude, up.latitude),
         coalesce(pl.longitude, up.longitude),
         i.body,
         (i.consented_at at time zone 'Asia/Tokyo')::date
  from public.memory_ideas i
  join public.memories m on m.id = i.memory_id
  left join public.places pl on pl.id = m.place_id
  left join public.user_places up on up.id = m.user_place_id
  where i.share_consent
  order by 2 nulls last, i.consented_at desc
  limit 1000;
end;
$$;

create or replace function public.admin_reports()
returns table (id uuid, kind text, body text, place_name text, place_slug text, memory_id uuid, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform public.require_admin();
  return query
  select r.id, r.kind, r.body, pl.native_name, pl.slug, r.memory_id, r.created_at
  from public.content_reports r
  left join public.places pl on pl.id = r.place_id
  where r.status = 'open'
  order by r.created_at
  limit 200;
end;
$$;

-- p_hide also takes the reported memory off its place.
create or replace function public.admin_resolve_report(p_id uuid, p_hide boolean default false)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_memory uuid;
begin
  perform public.require_admin();
  update public.content_reports set status = 'resolved' where id = p_id returning memory_id into v_memory;
  if p_hide and v_memory is not null then
    update public.memories set review_status = 'rejected' where id = v_memory and visibility = 'public';
  end if;
end;
$$;

revoke all on function public.admin_review_queue(), public.admin_review_memory(uuid, boolean, timestamptz), public.admin_place_ideas(),
  public.admin_reports(), public.admin_resolve_report(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.admin_review_queue(), public.admin_review_memory(uuid, boolean, timestamptz), public.admin_place_ideas(),
  public.admin_reports(), public.admin_resolve_report(uuid, boolean) to authenticated;

-- ─── 9. views ───────────────────────────────────────────────────────────────
-- Browsing is not visiting. A count per place per day, with nothing about who.
--   browsing        place_view_counts
--   a memory added  memories (kind 'past'; created_at = when it was added,
--                   remembered_on = when the visit was)
--   a check-in      touch_events / visits, written only by record_touch()
--   rewards         none exist yet

create table public.place_view_counts (
  place_id uuid not null references public.places (id) on delete cascade,
  view_date date not null,
  views bigint not null default 0 check (views >= 0),
  primary key (place_id, view_date)
);

alter table public.place_view_counts enable row level security;
revoke all on public.place_view_counts from anon, authenticated;
grant select on public.place_view_counts to service_role;

create or replace function public.record_place_view(p_place_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.place_view_counts (place_id, view_date, views)
  select p.id, (now() at time zone p.timezone)::date, 1
  from public.places p
  where p.id = p_place_id and p.status = 'published'
  on conflict (place_id, view_date) do update set views = public.place_view_counts.views + 1;
$$;
revoke all on function public.record_place_view(uuid) from public, anon, authenticated, service_role;
grant execute on function public.record_place_view(uuid) to anon, authenticated, service_role;

revoke truncate, trigger, references on public.user_places, public.memory_ideas, public.content_reports, public.place_view_counts
  from anon, authenticated;
