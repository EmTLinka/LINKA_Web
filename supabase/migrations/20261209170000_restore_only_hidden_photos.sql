-- Restoring a freeze must not review photos. 20261209130000 marked a photo
-- approved whenever its file was still in community-media, including one an
-- admin had rejected, and it also matched rows that were not hidden.
-- Only a row the freeze hid comes back. Its review_status stays as it was.
-- The public link returns only when that photo was already approved and the
-- file is still there.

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

  update public.memories
  set visibility = visibility_held,
      visibility_held = null
  where user_id = p_user_id and visibility_held is not null;

  return query select n_suggestions, n_reviews, n_suggestion_photos, n_memory_photos;
end;
$$;

revoke all on function public.restore_hidden_user(uuid) from public, anon;
grant execute on function public.restore_hidden_user(uuid) to authenticated;
