-- Tests for 20261209100000_suggestion_url_policy.sql.

reset role;
select t.ok(not (select prosecdef from pg_proc where oid = 'public.place_suggestion_url_policy()'::regprocedure), 'the url policy trigger runs as the writer');
select t.ok(not public.suggestion_reason_has_url('Honest words about the harbour.'), 'plain reason is allowed');
select t.ok(not public.suggestion_reason_has_url('the word https on its own'), 'https without a scheme is prose');
select t.ok(not public.suggestion_reason_has_url('orbit.ly is a longer name'), 'a longer name is not the shortener bit.ly');
select t.ok(public.suggestion_reason_has_url('See https://example.com/place'), 'https:// in the reason');
select t.ok(public.suggestion_reason_has_url('See HTTP://example.com'), 'scheme check ignores case');
select t.ok(public.suggestion_reason_has_url('hidden https ://example.com'), 'spaces do not hide a scheme');
select t.ok(public.suggestion_reason_has_url('the site is www.example.com'), 'www. in the reason');
select t.ok(public.suggestion_reason_has_url('bit.ly/abc'), 'bit.ly in the reason');
select t.ok(public.suggestion_reason_has_url('via t.co/xyz'), 't.co in the reason');
select t.ok(public.suggestion_reason_has_url('ｈｔｔｐ：／／example.com'), 'fullwidth scheme folds before the check');
select t.ok(public.suggestion_reason_has_url('http' || chr(8203) || '://example.com'), 'a zero-width character does not hide the scheme');

select t.ok(public.suggestion_reference_url_ok('https://example.com/cove'), 'https link is allowed');
select t.ok(public.suggestion_reference_url_ok('HTTPS://Example.COM/a?q=1#here'), 'scheme case does not matter');
select t.ok(not public.suggestion_reference_url_ok('http://example.com'), 'http is refused');
select t.ok(not public.suggestion_reference_url_ok('javascript:alert(1)'), 'javascript: is refused');
select t.ok(not public.suggestion_reference_url_ok('data:text/html,hi'), 'data: is refused');
select t.ok(not public.suggestion_reference_url_ok('https://user:pass@example.com'), 'credentials in the link are refused');

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestions (name, address, reason, reference_url)
  values ('Quiet cove', 'Sado', 'Quiet water in the evening.', '  https://example.com/cove  ');
select t.ok(
  (select reference_url = 'https://example.com/cove' from place_suggestions where name = 'Quiet cove'),
  'a stored link is trimmed and kept'
);

select t.fails_with(
  $$insert into place_suggestions (name, address, reason) values ('Linked', 'Sado', 'See https://example.com')$$,
  '23514', 'reason_contains_url', 'a reason with a URL is refused'
);
select t.fails_with(
  $$insert into place_suggestions (name, address, reason, reference_url) values ('Http', 'Sado', 'Quiet water.', 'http://example.com')$$,
  '23514', 'reference_url_https_only', 'http:// is refused'
);
select t.fails_with(
  $$insert into place_suggestions (name, address, reason, reference_url) values ('Script', 'Sado', 'Quiet water.', 'javascript:alert(1)')$$,
  '23514', 'reference_url_https_only', 'javascript: is refused on insert'
);
select t.fails_with(
  $$insert into place_suggestions (name, address, reason, reference_url) values ('Data', 'Sado', 'Quiet water.', 'data:text/html,hi')$$,
  '23514', 'reference_url_https_only', 'data: is refused on insert'
);
select t.ok((select count(*) from place_suggestions where name in ('Linked', 'Http', 'Script', 'Data')) = 0, 'a refused suggestion is not stored');

update place_suggestions set reason = 'Still quiet water.' where name = 'Quiet cove';
select t.ok((select reason = 'Still quiet water.' from place_suggestions where name = 'Quiet cove'), 'the proposer can still edit a clean reason');
select t.fails_with(
  $$update place_suggestions set reason = 'Now with bit.ly/abc' where name = 'Quiet cove'$$,
  '23514', 'reason_contains_url', 'an edit cannot add a shortener'
);
select t.fails_with(
  $$update place_suggestions set reference_url = 'http://example.com/cove' where name = 'Quiet cove'$$,
  '23514', 'reference_url_https_only', 'an edit cannot switch the link to http'
);
reset role;
