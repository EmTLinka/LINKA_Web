-- A report stayed out of the review queue once its author was frozen, so the
-- suggestion never appeared under 審査待ち. Keep it there; the card already
-- says the account is frozen.
--
-- Lifting a freeze also puts the hidden rows back. A public photo whose file
-- is still in community-media is linked again, even if the link was cleared
-- and the row was later marked rejected while that link was empty.

create or replace function public.admin_reports()
returns table (
  target_kind text,
  target_id uuid,
  user_id uuid,
  label text,
  top_reason text,
  priority integer,
  report_count integer,
  latest_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.target_kind, g.target_id, g.user_id, g.label, g.top_reason, g.priority, g.report_count, g.latest_at
  from (
    select
      r.target_kind,
      r.target_id,
      coalesce(s.user_id, rv.user_id) as user_id,
      coalesce(s.name, left(rv.body, 80)) as label,
      (array_agg(r.reason order by public.report_priority(r.reason), r.created_at desc))[1] as top_reason,
      min(public.report_priority(r.reason)) as priority,
      count(*)::integer as report_count,
      max(r.created_at) as latest_at
    from public.content_reports r
    left join public.place_suggestions s on r.target_kind = 'suggestion' and s.id = r.target_id
    left join public.place_reviews rv on r.target_kind = 'review' and rv.id = r.target_id
    where public.is_admin()
    group by r.target_kind, r.target_id, coalesce(s.user_id, rv.user_id), coalesce(s.name, left(rv.body, 80))
  ) g
  join public.profiles author on author.id = g.user_id
  order by g.priority, g.report_count desc, g.latest_at desc
  limit 100;
$$;

revoke all on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated;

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
      review_status = case
        when exists (
          select 1 from storage.objects o
          where o.bucket_id = 'community-media'
            and o.name = 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        ) then 'approved'
        else ph.review_status
      end,
      public_path = case
        when exists (
          select 1 from storage.objects o
          where o.bucket_id = 'community-media'
            and o.name = 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        ) then 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        else ph.public_path
      end
  where ph.user_id = p_user_id
    and (
      ph.status = 'hidden'
      or (
        ph.public_path is null
        and exists (
          select 1 from storage.objects o
          where o.bucket_id = 'community-media'
            and o.name = 'suggestions/' || ph.suggestion_id::text || '/' || ph.id::text || '.jpg'
        )
      )
    );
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

  perform * from public.restore_hidden_user(p_user_id);
  update public.profiles set banned_at = null where id = p_user_id;
end;
$$;

revoke all on function public.lift_user_ban(uuid) from public, anon;
grant execute on function public.lift_user_ban(uuid) to authenticated;
