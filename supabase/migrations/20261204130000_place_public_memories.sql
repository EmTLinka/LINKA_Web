-- A public memory can now show its words on the place, with its author's name.
--
-- Until now a public memory offered only its photographs to the place
-- (shared_memory_photos); the note, the idea and the author stayed on the
-- owner's row. People who made a memory public under those terms agreed to
-- share photos only, so their memories keep showing photos only.
--
-- shows_words marks a memory saved public under the new terms, where the form
-- says that its name, words, idea and photos appear on the place's page. The
-- app writes it together with visibility; it is false for every row that
-- exists today.

alter table public.memories
  add column if not exists shows_words boolean not null default false;

grant insert (shows_words) on public.memories to authenticated;
grant update (shows_words) on public.memories to authenticated;

comment on column public.memories.shows_words is
  'Saved public under terms that show the author''s name, note, idea and photos on the place. False: photos only.';

-- The memories a place shows with their words, newest first. Only what the
-- place page needs: the author's display name, never their account.
create or replace function public.place_public_memories(p_place_id uuid)
returns table (
  id uuid,
  author text,
  note text,
  idea text,
  remembered_on date,
  date_precision text,
  created_at timestamptz,
  photos jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, p.display_name, m.note, m.idea, m.remembered_on, m.date_precision, m.created_at,
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', ph.id, 'storage_path', ph.storage_path, 'width', ph.width, 'height', ph.height, 'position', ph.position)
                  order by ph.position)
           from public.memory_photos ph
           where ph.memory_id = m.id
             -- As shared_memory_photos: never a path that names an account.
             and split_part(ph.storage_path, '/', 1) <> m.user_id::text
             and not exists (select 1 from public.profiles pr where pr.id::text = split_part(ph.storage_path, '/', 1))
         ), '[]'::jsonb)
  from public.memories m
  left join public.profiles p on p.id = m.user_id
  where m.place_id = p_place_id
    and m.visibility = 'public'
    and m.shows_words
    and (nullif(btrim(coalesce(m.note, '')), '') is not null
         or nullif(btrim(coalesce(m.idea, '')), '') is not null
         or exists (select 1 from public.memory_photos ph where ph.memory_id = m.id))
  order by m.created_at desc
  limit 50
$$;

revoke all on function public.place_public_memories(uuid) from public;
grant execute on function public.place_public_memories(uuid) to anon, authenticated, service_role;
