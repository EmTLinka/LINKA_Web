-- A small idea for the place, kept with the memory and never with the diary
-- the place is offered.
--
-- Publishing a memory (visibility = 'public') offers its photographs only.
-- shared_memory_photos does not return this column, and there is no public
-- SELECT policy on memories, so another account cannot read it. Agreeing to
-- send it to the area is a separate place_suggestions row, written only when
-- the author asks.
--
-- The same migration restores the column INSERT grants the journal uses.
-- authenticated never receives table-level INSERT. Postgres reports a missing
-- column grant as "permission denied for table memories" and suggests
-- GRANT INSERT ON the table — that hint would also open user_id. Creating the
-- memory is what a photograph is attached to, so a missing grant here is why
-- a photo never uploads.

alter table public.memories
  add column idea text check (idea is null or char_length(btrim(idea)) between 1 and 200);

comment on column public.memories.idea is
  'Private idea for the place. Not part of a public memory; sharing it is a separate suggestion.';

grant insert (
  visit_id,
  place_id,
  note,
  cover_photo_id,
  mood,
  visibility,
  kind,
  place_label,
  remembered_on,
  date_precision,
  idea
) on public.memories to authenticated;

grant update (
  note,
  cover_photo_id,
  mood,
  visibility,
  place_id,
  place_label,
  remembered_on,
  date_precision,
  idea
) on public.memories to authenticated;

-- The photograph row, written after the memory exists.
grant insert (memory_id, storage_path, width, height, alt, position) on public.memory_photos to authenticated;
grant update (alt, position) on public.memory_photos to authenticated;
