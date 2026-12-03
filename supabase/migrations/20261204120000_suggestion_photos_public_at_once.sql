-- A public suggestion's photos are public at once, like its words.
--
-- The proposer's phone uploads each photo twice: the private original (as
-- before, for LINKA) and the same re-encoded copy (no EXIF, no location)
-- into community-media under suggestions/<suggestion id>/. Then
-- publish_own_suggestion_photo() records that copy as the public one.
--
-- Only while the suggestion is public (open … published) and only for a
-- photo LINKA has not rejected. An admin can still take a photo down
-- afterwards (admin_review_suggestion_photo with p_approve = false). A
-- LINKA-only suggestion's photos stay pending until an admin opens them.

create policy "Community media: proposers add photos to their public suggestions"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'community-media'
    and (storage.foldername(name))[1] = 'suggestions'
    and exists (
      select 1 from public.place_suggestions s
      where s.id::text = (storage.foldername(name))[2]
        and s.user_id = (select auth.uid())
        and public.is_public_suggestion_status(s.status)
    )
  );

create or replace function public.publish_own_suggestion_photo(p_photo_id uuid, p_public_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_suggestion uuid;
begin
  select ph.suggestion_id into v_suggestion
  from public.place_suggestion_photos ph
  join public.place_suggestions s on s.id = ph.suggestion_id
  where ph.id = p_photo_id
    and ph.user_id = auth.uid()
    and ph.review_status = 'pending'
    and public.is_public_suggestion_status(s.status);
  if not found then
    raise exception 'not_publishable' using errcode = '42501';
  end if;
  if p_public_path is null or p_public_path not like 'suggestions/' || v_suggestion::text || '/%' then
    raise exception 'bad_path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'community-media' and o.name = p_public_path) then
    raise exception 'no_public_copy' using errcode = '22023';
  end if;

  update public.place_suggestion_photos
  set review_status = 'approved', public_path = p_public_path
  where id = p_photo_id;
end;
$$;

revoke execute on function public.publish_own_suggestion_photo(uuid, text) from public, anon;
grant execute on function public.publish_own_suggestion_photo(uuid, text) to authenticated;
