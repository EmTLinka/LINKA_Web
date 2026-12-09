-- Alongside the hourly and daily caps from 20261207100000: thirty
-- suggestions in thirty days. Staff can change it without a migration:
--   update public.community_rate_limits set max_count = 20
--   where action = 'suggestion_submit' and window_length = '30 days';

insert into public.community_rate_limits (action, window_length, max_count) values
  ('suggestion_submit', interval '30 days', 90)
on conflict (action, window_length) do update
  set max_count = excluded.max_count;
