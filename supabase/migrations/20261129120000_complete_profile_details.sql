-- The completion time is a fact about when the questions were finished, not a
-- value the account chooses. Column grants let a client write any timestamp,
-- including one in the future. Only this function may set it, and only to
-- now(), keeping the first stamp if the questions are finished again.

revoke insert (profile_details_completed_at) on public.profiles from authenticated;
revoke update (profile_details_completed_at) on public.profiles from authenticated;

create or replace function public.complete_profile_details()
returns timestamptz
language sql
volatile
security definer
set search_path = ''
as $$
  update public.profiles
  set profile_details_completed_at = coalesce(profile_details_completed_at, now())
  where id = auth.uid()
  returning profile_details_completed_at;
$$;

revoke execute on function public.complete_profile_details() from public, anon, service_role;
grant execute on function public.complete_profile_details() to authenticated;
