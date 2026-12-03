-- The mark a person put on the map while proposing a place, kept with the
-- memory so the journal page can show it. A memory of a place already on
-- LINKA has none.

alter table public.memories
  add column if not exists proposal_lat double precision,
  add column if not exists proposal_lng double precision;

alter table public.memories drop constraint if exists memories_proposal_point_check;
alter table public.memories
  add constraint memories_proposal_point_check
  check (
    (proposal_lat is null and proposal_lng is null)
    or (
      proposal_lat between -90 and 90
      and proposal_lng between -180 and 180
      and place_id is null
      and place_label is not null
    )
  );

comment on column public.memories.proposal_lat is
  'Latitude of a new place marked on the map with this memory.';
comment on column public.memories.proposal_lng is
  'Longitude of a new place marked on the map with this memory.';

grant insert (proposal_lat, proposal_lng) on public.memories to authenticated;
grant update (proposal_lat, proposal_lng) on public.memories to authenticated;
