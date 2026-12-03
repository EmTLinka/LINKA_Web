-- The kind of a place proposed from a journal memory (a shop, a lake, a mountain).
-- It stays on the memory. A memory of a place already on LINKA has none.

alter table public.memories
  add column proposal_kind text;

alter table public.memories
  add constraint memories_proposal_kind_check
  check (
    proposal_kind is null
    or proposal_kind in ('shop', 'food', 'nature', 'lake', 'mountain', 'sea', 'onsen', 'town', 'other')
  );

alter table public.memories
  add constraint memories_proposal_kind_needs_label
  check (proposal_kind is null or (place_id is null and place_label is not null));

comment on column public.memories.proposal_kind is
  'Kind of a new place proposed with this memory. Null when the memory is of a place already on LINKA.';

grant insert (proposal_kind) on public.memories to authenticated;
grant update (proposal_kind) on public.memories to authenticated;
