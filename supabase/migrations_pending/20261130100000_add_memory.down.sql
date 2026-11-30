-- ============================================================================
-- DOWN for 20261130100000_add_memory.sql — NOT A MIGRATION. Never place it in
-- supabase/migrations/. Run by hand only, after explicit approval, as one
-- transaction, and roll the app back first.
--
-- Refuses while anything people made since would be lost or exposed:
--   past journal entries (as the earlier down files do), own places, ideas,
--   reports, bios, and shared memories that were never approved — dropping
--   review_status would publish them.
-- What is lost for good once it runs (export first if wanted):
--   place_view_counts, review decisions, share_note, consent times.
-- ============================================================================

do $$
begin
  if exists (select 1 from public.memories where kind = 'past') then
    raise exception 'add_memory down: % past journal entries exist — export them first',
      (select count(*) from public.memories where kind = 'past');
  end if;
  if exists (select 1 from public.memories where visibility = 'public' and review_status <> 'approved') then
    raise exception 'add_memory down: unapproved shared memories exist — set them private first, or this would publish them';
  end if;
  if exists (select 1 from public.user_places) or exists (select 1 from public.memory_ideas)
     or exists (select 1 from public.content_reports) or exists (select 1 from public.profiles where bio is not null) then
    raise exception 'add_memory down: own places, ideas, reports or bios exist — export and delete them first';
  end if;
end
$$;

drop function public.record_place_view(uuid);
drop table public.place_view_counts;

drop policy "Memory photos: admin reads submitted" on storage.objects;
drop function public.memory_photo_is_submitted(text);
drop function public.admin_review_queue();
drop function public.admin_review_memory(uuid, boolean, timestamptz);
drop function public.admin_place_ideas();
drop function public.admin_reports();
drop function public.admin_resolve_report(uuid, boolean);
drop function public.require_admin();
drop function public.place_traveller_memories(uuid);

-- Back to 20261117: shared means visible.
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
    and split_part(ph.storage_path, '/', 1) <> m.user_id::text
    and not exists (
      select 1 from public.profiles p
      where p.id::text = split_part(ph.storage_path, '/', 1)
    )
  order by m.created_at, ph.position;
$$;

drop trigger content_reports_rate_limit on public.content_reports;
drop table public.content_reports;
delete from public.community_action_log where action = 'content_report';
delete from public.community_rate_limits where action = 'content_report';
alter table public.community_rate_limits drop constraint community_rate_limits_action_check;
alter table public.community_rate_limits add constraint community_rate_limits_action_check
  check (action in ('suggestion_submit', 'suggestion_support', 'suggestion_photo'));

-- Back to 20261117: the upload rule without the recorded-name check.
drop policy "Memory photos: owner uploads" on storage.objects;
create policy "Memory photos: owner uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'memory-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.memory_photo_folder_owned(name)
    )
  );
drop function public.memory_photo_is_recorded(text);

drop table public.memory_ideas;
drop function public.memory_idea_consent_time();

drop trigger memory_photos_review_reset on public.memory_photos;
drop trigger memory_photos_limit on public.memory_photos;
drop function public.memory_photo_review_reset();
drop function public.memory_photo_limit();

drop trigger memories_review_reset on public.memories;
drop function public.memory_review_reset();

drop policy "Users create past journal entries" on public.memories;
drop policy "Users update own memories" on public.memories;
revoke insert (id, user_place_id, share_note) on public.memories from authenticated;
revoke update (user_place_id, share_note) on public.memories from authenticated;

drop index public.memories_shared_idx;
alter table public.memories drop constraint memories_one_place;
alter table public.memories drop constraint memories_visit_no_user_place;
alter table public.memories drop column user_place_id, drop column share_note, drop column review_status;
-- No past entry exists here (checked above), so the old rule holds again.
alter table public.memories
  add constraint memories_past_has_where check (kind <> 'past' or place_id is not null or place_label is not null);

create policy "Users create past journal entries"
  on public.memories for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and kind = 'past'
    and visit_id is null
    and (place_id is null or exists (select 1 from public.places p where p.id = place_id and p.status = 'published'))
  );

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
      or (kind = 'past' and (place_id is null or exists (select 1 from public.places p where p.id = place_id and p.status = 'published')))
    )
  );

drop table public.user_places;

revoke insert (bio), update (bio) on public.profiles from authenticated;
alter table public.profiles drop column bio;
