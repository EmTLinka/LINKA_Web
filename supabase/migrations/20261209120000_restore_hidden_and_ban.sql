-- Undo a freeze. Hiding never deleted the files; it only marked rows and
-- forgot the public photo link. Restoring puts each suggestion back to the
-- stage it had before it was hidden, and puts an approved photo's public
-- link back when that copy is still in community-media.
-- Lifting the freeze only clears profiles.banned_at, so the two can be undone
-- separately.

drop function public.admin_suggestions();

create function public.admin_suggestions()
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
  banned_at timestamptz,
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
         p.banned_at,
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

revoke all on function public.admin_suggestions() from public, anon;
grant execute on function public.admin_suggestions() to authenticated;

create or replace function public.restore_hidden_user(p_user_id uuid)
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
  n_suggestions integer := 0;
  n_reviews integer := 0;
  n_suggestion_photos integer := 0;
  n_memory_photos integer := 0;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.place_suggestions s
  set status = coalesce((
    select e.status
    from public.place_suggestion_events e
    where e.suggestion_id = s.id
      and e.kind = 'status'
      and e.status <> 'hidden'
    order by e.occurred_at desc
    limit 1
  ), case when s.opened_at is null then 'submitted' else 'open' end)
  where s.user_id = p_user_id and s.status = 'hidden';
  get diagnostics n_suggestions = row_count;

  update public.place_reviews
  set status = 'visible'
  where user_id = p_user_id and status = 'hidden';
  get diagnostics n_reviews = row_count;

  update public.place_suggestion_photos ph
  set status = 'visible',
      public_path = case
        when ph.review_status = 'approved' and exists (
          select 1 from storage.objects o
          where o.bucket_id = 'community-media'
            and o.name = 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        ) then 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        else null
      end
  where ph.user_id = p_user_id and ph.status = 'hidden';
  get diagnostics n_suggestion_photos = row_count;

  update public.memory_photos
  set status = 'visible'
  where user_id = p_user_id and status = 'hidden';
  get diagnostics n_memory_photos = row_count;

  return query select n_suggestions, n_reviews, n_suggestion_photos, n_memory_photos;
end;
$$;

revoke all on function public.restore_hidden_user(uuid) from public, anon;
grant execute on function public.restore_hidden_user(uuid) to authenticated;

create or replace function public.lift_user_ban(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.profiles set banned_at = null where id = p_user_id;
end;
$$;

revoke all on function public.lift_user_ban(uuid) from public, anon;
grant execute on function public.lift_user_ban(uuid) to authenticated;
