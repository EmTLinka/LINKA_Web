-- A suggestion's reason is prose. A web address goes in reference_url, and
-- that column is opened as a link, so its scheme is https only.
--
-- The original column check (reference_url ~ '^https?://') already refuses
-- javascript: and data:. It still allows http://, and it says nothing about
-- the reason. This trigger is the rest of the rule. It runs for every role,
-- including staff, and only when the column being judged actually changes —
-- so an older http link can stay until someone edits that field.
--
-- Keep the patterns in step with src/features/community/urlPolicy.ts.

create or replace function public.suggestion_url_scan(body text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select regexp_replace(
    lower(
      regexp_replace(
        normalize(body, NFKC),
        '[' || chr(173) || chr(8203) || chr(8204) || chr(8205) || chr(8288) || chr(65279) || ']',
        '',
        'g'
      )
    ),
    '[' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || ' ' || chr(8232) || chr(8233) || ']+',
    ' ',
    'g'
  );
$$;

create or replace function public.suggestion_reason_has_url(body text)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select scanned ~ 'https? *: */ */|www *\.'
      or scanned ~ '(^|[^a-z0-9.])(bit\.ly|bitly\.com|t\.co|goo\.gl|tinyurl\.com|tiny\.cc|tiny\.one|tiny\.pl|ow\.ly|is\.gd|v\.gd|buff\.ly|adf\.ly|bit\.do|cutt\.ly|rb\.gy|shorturl\.at|rebrand\.ly|t\.ly|lnkd\.in|youtu\.be|amzn\.to|fb\.me|wp\.me|short\.io|short\.gy|clck\.ru|db\.tt|qr\.ae|cur\.lv|ity\.im|q\.gs|po\.st|bc\.vc|j\.mp|tr\.im|lnk\.to|zpr\.io|b\.link|x\.co|u\.to|s\.id|soo\.gd|bl\.ink|gg\.gg)([^a-z0-9.]|$)'
  from (select public.suggestion_url_scan(body) as scanned) s;
$$;

create or replace function public.suggestion_reference_url_ok(link text)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select char_length(link) <= 2000
     and link ~* '^https://[^[:space:][:cntrl:]@\\/?#]+(\.[^[:space:][:cntrl:]@\\/?#]+)+(:[0-9]{2,5})?([/?#][^[:space:][:cntrl:]\\]*)?$';
$$;

revoke all on function public.suggestion_url_scan(text) from public, anon, authenticated;
revoke all on function public.suggestion_reason_has_url(text) from public, anon, authenticated;
revoke all on function public.suggestion_reference_url_ok(text) from public, anon, authenticated;

create or replace function public.place_suggestion_url_policy()
returns trigger
language plpgsql
security definer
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

create trigger place_suggestions_url_policy
  before insert or update on public.place_suggestions
  for each row execute function public.place_suggestion_url_policy();
