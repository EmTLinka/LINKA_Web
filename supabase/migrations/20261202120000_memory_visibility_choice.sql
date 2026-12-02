-- The author chooses again whether a memory stays private or offers its
-- photographs to the place. The note, the mood, the date, the idea and the
-- author stay on the owner's row. shared_memory_photos returns photographs
-- only, and never a path that starts with an account id.

alter table public.memories drop constraint if exists memories_visibility_check;
alter table public.memories
  add constraint memories_visibility_check check (visibility in ('private', 'public'));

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

revoke all on function public.memory_photo_is_shared(text) from public, anon, authenticated, service_role;
revoke all on function public.shared_memory_photos(uuid) from public, anon, authenticated, service_role;
grant execute on function public.memory_photo_is_shared(text) to anon, authenticated, service_role;
grant execute on function public.shared_memory_photos(uuid) to anon, authenticated, service_role;

drop policy if exists "Public memory photos are readable" on storage.objects;
create policy "Public memory photos are readable"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'memory-photos'
    and public.memory_photo_is_shared(name)
  );
