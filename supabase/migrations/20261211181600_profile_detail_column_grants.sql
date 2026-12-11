-- 20261126160000 granted the optional profile columns, and
-- 20261129120000 took profile_details_completed_at back. The database the
-- public site uses still has the nickname grants, but not these, so the last
-- onboarding save is refused (42501 permission denied for table profiles).
-- Grant them again. The completion time stays with complete_profile_details().

grant insert (
  residence_country,
  residence_prefecture,
  travel_frequency,
  household
) on public.profiles to authenticated;

grant update (
  residence_country,
  residence_prefecture,
  travel_frequency,
  household
) on public.profiles to authenticated;
