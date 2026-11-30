-- Applied after every migration: what the seeded accounts need to count as
-- finished accounts in the app as it is now. Accounts need a nickname and a
-- completed profile (profile_details_completed_at), or every signed-in test
-- is sent to /onboarding.
update public.profiles set profile_details_completed_at = coalesce(profile_details_completed_at, now());
