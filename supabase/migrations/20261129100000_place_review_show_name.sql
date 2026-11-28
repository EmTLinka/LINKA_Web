-- The author chooses whether the note carries their nickname.
-- A hidden name is absent from the public feed; the words stay.

alter table public.place_reviews
  add column show_name boolean not null default true;

grant insert (show_name) on public.place_reviews to authenticated;

create or replace function public.place_review_feed(
  p_place_id uuid default null,
  p_before timestamptz default null,
  p_limit integer default 300
)
returns table (
  id uuid,
  place_id uuid,
  body text,
  created_at timestamptz,
  author_name text,
  mine boolean,
  total integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 300), 1), 300);
begin
  if p_place_id is not null then
    return query
    select
      r.id,
      r.place_id,
      r.body,
      r.created_at,
      case when r.show_name then nullif(btrim(pr.display_name), '') end,
      r.user_id is not distinct from auth.uid(),
      (select count(*)::integer
       from public.place_reviews c
       join public.places cp on cp.id = c.place_id
       where c.place_id = p_place_id
         and cp.status = 'published'
         and cp.kind = 'destination')
    from public.place_reviews r
    join public.places pl on pl.id = r.place_id
    left join public.profiles pr on pr.id = r.user_id
    where r.place_id = p_place_id
      and pl.status = 'published'
      and pl.kind = 'destination'
      and (p_before is null or r.created_at < p_before)
    order by r.created_at desc
    limit lim;
  else
    return query
    select
      r.id,
      r.place_id,
      r.body,
      r.created_at,
      case when r.show_name then nullif(btrim(pr.display_name), '') end,
      r.user_id is not distinct from auth.uid(),
      (select count(*)::integer
       from public.place_reviews c
       left join public.places cp on cp.id = c.place_id
       where c.place_id is null
          or (cp.status = 'published' and cp.kind = 'destination'))
    from public.place_reviews r
    left join public.places pl on pl.id = r.place_id
    left join public.profiles pr on pr.id = r.user_id
    where (r.place_id is null or (pl.status = 'published' and pl.kind = 'destination'))
      and (p_before is null or r.created_at < p_before)
    order by r.created_at desc
    limit lim;
  end if;
end;
$$;
