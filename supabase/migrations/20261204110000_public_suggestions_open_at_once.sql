-- A suggestion the proposer makes public goes straight to Community.
--
-- Until now every suggestion started `submitted` (private) and waited for
-- LINKA to open it. Now the proposer chooses, on the Suggest form and on a
-- journal memory: public (the default) or LINKA only.
--
--   share_now = true   → inserted as `open`: listed in Community at once,
--                        with the proposer's own words as its public reason,
--                        their area cut down to its town (no house numbers)
--                        and their mark rounded to about a kilometre.
--   share_now = false  → `submitted`, private, as before.
--
-- What still needs LINKA (an admin): moving it along (検討中 → 準備中) and
-- making it a LINKA place on the map; and every photo, which stays private
-- until approved (admin_review_suggestion_photo).

alter table public.place_suggestions
  add column if not exists share_now boolean not null default false;

grant insert (share_now) on public.place_suggestions to authenticated;

create or replace function public.place_suggestion_open_at_once()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.share_now then
    new.status := 'open';
    new.opened_at := now();
    new.public_reason := new.reason;
    new.public_area := nullif(btrim(regexp_replace(left(coalesce(new.address, ''), 120), '[0-9０-９].*$', '')), '');
    if new.latitude is not null and new.longitude is not null then
      new.public_latitude := round(new.latitude::numeric, 2)::double precision;
      new.public_longitude := round(new.longitude::numeric, 2)::double precision;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.place_suggestion_open_at_once() from public, anon, authenticated;

-- Named to run before place_suggestions_status_changed (triggers fire in name
-- order), so the first logged status is `open`.
create trigger place_suggestions_auto_open
  before insert on public.place_suggestions
  for each row execute function public.place_suggestion_open_at_once();

-- The insert check sees the row after BEFORE triggers: allow `open` only when
-- the proposer asked for it. A client still cannot name status itself.
drop policy if exists "Users submit suggestions" on public.place_suggestions;
create policy "Users submit suggestions"
  on public.place_suggestions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and reviewed_by is null
    and (status = 'submitted' or (status = 'open' and share_now))
  );
