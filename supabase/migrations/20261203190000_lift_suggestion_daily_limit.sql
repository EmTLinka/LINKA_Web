-- Proposing a place is not rate limited. The trigger only enforces rows
-- that exist, so removing these rows lifts every suggestion_submit cap.

delete from public.community_rate_limits
where action = 'suggestion_submit';
