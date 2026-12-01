-- Photographs upload to `m/<memory id>/<file>`, not `<account id>/…`.
-- The storage policy from the first memories migration only allows a key
-- whose first folder is the account id. A key starting with `m` is then
-- refused as "new row violates row-level security policy" (storage 403,
-- AccessDenied) before a memory_photos row is written.
--
-- Safe to run again: the function and policies are replaced in place.

create or replace function public.memory_photo_folder_owned(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select split_part(p_path, '/', 1) = 'm'
    and exists (
      select 1
      from public.memories m
      where m.id::text = split_part(p_path, '/', 2)
        and m.user_id = (select auth.uid())
    );
$$;

revoke all on function public.memory_photo_folder_owned(text) from public, anon, authenticated, service_role;
grant execute on function public.memory_photo_folder_owned(text) to authenticated;

alter table public.memory_photos drop constraint if exists memory_photos_path_is_owners;
alter table public.memory_photos add constraint memory_photos_path_is_owners check (
  storage_path like user_id::text || '/%'
  or storage_path like 'm/' || memory_id::text || '/%'
);

drop policy if exists "Memory photos: owner reads" on storage.objects;
create policy "Memory photos: owner reads"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'memory-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.memory_photo_folder_owned(name)
    )
  );

drop policy if exists "Memory photos: owner uploads" on storage.objects;
create policy "Memory photos: owner uploads"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'memory-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.memory_photo_folder_owned(name)
    )
  );

drop policy if exists "Memory photos: owner deletes" on storage.objects;
create policy "Memory photos: owner deletes"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'memory-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.memory_photo_folder_owned(name)
    )
  );
