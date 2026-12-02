-- A memory stays with its author. Offering photographs to a place has been
-- removed, so a row that was public is private again, and a later write cannot
-- mark one public. Guests no longer have a function or a storage policy that
-- reads those files. The owner's own read, upload and delete policies stay.

update public.memories
  set visibility = 'private'
  where visibility is distinct from 'private';

drop policy if exists "Public memory photos are readable" on storage.objects;

drop function if exists public.shared_memory_photos(uuid);
drop function if exists public.memory_photo_is_shared(text);

alter table public.memories drop constraint if exists memories_visibility_check;
alter table public.memories
  add constraint memories_visibility_check check (visibility = 'private');
