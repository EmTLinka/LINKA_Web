-- A public suggestion is listed in Community at insert time
-- (place_suggestions_auto_open copies the proposer's reason as-is).
-- 20261203190000 removed every suggestion_submit row, and the trigger
-- only enforces rows that exist, so one account could publish without limit.
--
-- Three an hour, ten a day. Staff can change either without a migration:
--   update public.community_rate_limits set max_count = 5
--   where action = 'suggestion_submit' and window_length = '1 hour';

insert into public.community_rate_limits (action, window_length, max_count) values
  ('suggestion_submit', interval '1 hour', 3),
  ('suggestion_submit', interval '1 day',  10)
on conflict (action, window_length) do update
  set max_count = excluded.max_count;
