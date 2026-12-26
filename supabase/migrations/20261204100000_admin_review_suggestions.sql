-- LINKA reviews suggestions from the app, as an admin (profiles.role = 'admin').
--
-- Until now opening a suggestion took staff tooling (the service role), so
-- every suggestion — including those sent from a journal memory — stayed
-- `submitted` and never reached Community. These functions let a signed-in
-- admin do the same from /admin/suggestions_management:
--
--   admin_suggestions()                 every suggestion with its proposer's
--                                       own words, point and photos
--   admin_review_suggestion(...)        open / move along / decline one, and
--                                       write its public area, point and reason
--   admin_review_suggestion_photo(...)  approve (with its public copy) or reject
--
-- The rules of 20260928100400 still hold: an admin never reviews their own
-- suggestion, and the proposer's original reason is never changed (the
-- guard trigger). Opening copies the reason into public_reason (the status
-- trigger) unless the admin wrote a moderated one.

create or replace function public.admin_suggestions()
returns table (
  id uuid,
  user_id uuid,
  proposer_name text,
  attribution text,
  name text,
  address text,
  latitude double precision,
  longitude double precision,
  reason text,
  reference_url text,
  locale text,
  status text,
  public_area text,
  public_reason text,
  public_latitude double precision,
  public_longitude double precision,
  support_count integer,
  created_at timestamptz,
  opened_at timestamptz,
  photos jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.user_id, p.display_name, s.attribution, s.name, s.address, s.latitude, s.longitude,
         s.reason, s.reference_url, s.locale, s.status, s.public_area, s.public_reason,
         s.public_latitude, s.public_longitude, s.support_count, s.created_at, s.opened_at,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', ph.id, 'storage_path', ph.storage_path, 'width', ph.width, 'height', ph.height,
                    'review_status', ph.review_status, 'public_path', ph.public_path)
                  order by ph.position)
           from public.place_suggestion_photos ph
           where ph.suggestion_id = s.id
         ), '[]'::jsonb)
  from public.place_suggestions s
  left join public.profiles p on p.id = s.user_id
  where public.is_admin()
  order by s.created_at desc
  limit 300
$$;

create or replace function public.admin_review_suggestion(
  p_id uuid,
  p_status text,
  p_public_area text default null,
  p_public_reason text default null,
  p_public_latitude double precision default null,
  p_public_longitude double precision default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_status not in ('open', 'under_review', 'contacting_partner', 'approved', 'declined', 'duplicate') then
    raise exception 'bad_status' using errcode = '22023';
  end if;
  select user_id into v_owner from public.place_suggestions where id = p_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_owner = auth.uid() then
    raise exception 'own_suggestion' using errcode = '42501';
  end if;
  if (p_public_latitude is null) <> (p_public_longitude is null) then
    raise exception 'point_pair' using errcode = '22023';
  end if;

  update public.place_suggestions
  set status = p_status,
      public_area = coalesce(nullif(btrim(p_public_area), ''), public_area),
      public_reason = coalesce(nullif(btrim(p_public_reason), ''), public_reason),
      public_latitude = p_public_latitude,
      public_longitude = p_public_longitude,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id;
end;
$$;

create or replace function public.admin_review_suggestion_photo(p_photo_id uuid, p_approve boolean, p_public_path text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_approve and (p_public_path is null or p_public_path not like 'suggestions/%') then
    raise exception 'public_path_required' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.place_suggestion_photos ph
    where ph.id = p_photo_id and ph.user_id = auth.uid()
  ) then
    raise exception 'own_suggestion' using errcode = '42501';
  end if;

  update public.place_suggestion_photos
  set review_status = case when p_approve then 'approved' else 'rejected' end,
      public_path = case when p_approve then p_public_path else null end
  where id = p_photo_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_suggestions() from public, anon;
revoke execute on function public.admin_review_suggestion(uuid, text, text, text, double precision, double precision) from public, anon;
revoke execute on function public.admin_review_suggestion_photo(uuid, boolean, text) from public, anon;
grant execute on function public.admin_suggestions() to authenticated;
grant execute on function public.admin_review_suggestion(uuid, text, text, text, double precision, double precision) to authenticated;
grant execute on function public.admin_review_suggestion_photo(uuid, boolean, text) to authenticated;

-- The approved copy goes into community-media under suggestions/, uploaded by
-- the admin's browser. Nobody else writes there from a client.
create policy "Community media: admins add suggestion photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'community-media' and (storage.foldername(name))[1] = 'suggestions' and public.is_admin());

create policy "Community media: admins remove suggestion photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'community-media' and (storage.foldername(name))[1] = 'suggestions' and public.is_admin());
