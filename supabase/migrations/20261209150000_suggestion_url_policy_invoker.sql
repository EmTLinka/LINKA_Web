-- place_suggestion_url_policy only reads NEW and OLD. It does not need the
-- owner's rights. Running as the writer means a later edit of this function
-- cannot quietly gain them.
--
-- The scanners stay revoked from anon. The writer has to be allowed to call
-- them: this trigger now runs as that role, and it calls them while judging
-- the row.

create or replace function public.place_suggestion_url_policy()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  link text;
  check_reason boolean := false;
  check_link boolean := false;
begin
  if tg_op = 'INSERT' then
    check_reason := true;
    check_link := true;
  else
    check_reason := new.reason is distinct from old.reason;
    check_link := new.reference_url is distinct from old.reference_url;
  end if;

  if check_reason and public.suggestion_reason_has_url(new.reason) then
    raise exception 'reason_contains_url' using errcode = '23514',
      hint = 'Put the link in reference_url. The reason cannot contain a web address.';
  end if;

  if check_link then
    link := nullif(btrim(new.reference_url), '');
    if link is not null and not public.suggestion_reference_url_ok(link) then
      raise exception 'reference_url_https_only' using errcode = '23514',
        hint = 'reference_url must be an https:// address.';
    end if;
    new.reference_url := link;
  end if;

  return new;
end;
$$;

revoke all on function public.place_suggestion_url_policy() from public, anon, authenticated;

grant execute on function public.suggestion_url_scan(text) to authenticated, service_role;
grant execute on function public.suggestion_reason_has_url(text) to authenticated, service_role;
grant execute on function public.suggestion_reference_url_ok(text) to authenticated, service_role;
