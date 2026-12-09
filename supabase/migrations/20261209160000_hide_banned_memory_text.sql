-- hide_and_ban_user marked photographs hidden and left the memory public,
-- so place_public_memories kept showing the note and the idea.
-- A public memory becomes private with the freeze. visibility_held remembers
-- that it was public, so restoring the account puts those rows back and does
-- not publish a memory the author kept private.

alter table public.memories
  add column if not exists visibility_held text
  check (visibility_held is null or visibility_held = 'public');

comment on column public.memories.visibility_held is
  'Set while hide_and_ban_user has this public memory set to private. Null means the author''s own visibility stands.';

create or replace function public.memory_reject_public_while_banned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility = 'public'
     and new.visibility is distinct from old.visibility
     and auth.uid() is not null
     and exists (
       select 1 from public.profiles p where p.id = auth.uid() and p.banned_at is not null
     ) then
    raise exception 'account_banned' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.memory_reject_public_while_banned() from public, anon, authenticated;

drop trigger if exists memories_reject_public_while_banned on public.memories;
create trigger memories_reject_public_while_banned
  before update of visibility on public.memories
  for each row execute function public.memory_reject_public_while_banned();

create or replace function public.hide_and_ban_user(p_user_id uuid)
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
  v_role text;
  n_suggestions integer := 0;
  n_reviews integer := 0;
  n_suggestion_photos integer := 0;
  n_memory_photos integer := 0;
begin
  if not public.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_ban_self' using errcode = '42501';
  end if;

  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_role = 'admin' then
    raise exception 'cannot_ban_admin' using errcode = '42501';
  end if;

  update public.profiles set banned_at = now() where id = p_user_id;

  update public.place_suggestions
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_suggestions = row_count;

  update public.place_reviews
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_reviews = row_count;

  -- public_path is what Community links. Clearing it takes the picture down
  -- even if a copy remains in the public bucket.
  update public.place_suggestion_photos
  set status = 'hidden', public_path = null
  where user_id = p_user_id and (status is distinct from 'hidden' or public_path is not null);
  get diagnostics n_suggestion_photos = row_count;

  update public.memory_photos
  set status = 'hidden'
  where user_id = p_user_id and status is distinct from 'hidden';
  get diagnostics n_memory_photos = row_count;

  update public.memories
  set visibility_held = visibility,
      visibility = 'private'
  where user_id = p_user_id and visibility = 'public';

  return query select n_suggestions, n_reviews, n_suggestion_photos, n_memory_photos;
end;
$$;

revoke all on function public.hide_and_ban_user(uuid) from public, anon;
grant execute on function public.hide_and_ban_user(uuid) to authenticated;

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

  update public.memories
  set visibility = visibility_held,
      visibility_held = null
  where user_id = p_user_id and visibility_held is not null;

  return query select n_suggestions, n_reviews, n_suggestion_photos, n_memory_photos;
end;
$$;

revoke all on function public.restore_hidden_user(uuid) from public, anon;
grant execute on function public.restore_hidden_user(uuid) to authenticated;
