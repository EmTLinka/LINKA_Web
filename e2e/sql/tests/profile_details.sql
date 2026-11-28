-- The completion time is the database clock. A client cannot choose it.

select t.ok(
  not has_column_privilege('authenticated', 'public.profiles', 'profile_details_completed_at', 'INSERT')
  and not has_column_privilege('authenticated', 'public.profiles', 'profile_details_completed_at', 'UPDATE'),
  'authenticated cannot write the completion time'
);

select t.ok(
  has_column_privilege('authenticated', 'public.profiles', 'household', 'UPDATE')
  and has_column_privilege('authenticated', 'public.profiles', 'residence_country', 'UPDATE'),
  'authenticated can still write the optional answers'
);

select t.ok(
  not has_function_privilege('anon', 'public.complete_profile_details()', 'EXECUTE')
  and not has_function_privilege('public', 'public.complete_profile_details()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.complete_profile_details()', 'EXECUTE'),
  'only a signed-in account can finish the profile questions'
);

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;

select t.fails(
  $$update public.profiles set profile_details_completed_at = timestamptz '2099-01-01' where id = auth.uid()$$,
  '42501',
  'a chosen completion time is refused'
);

update public.profiles set household = 'alone' where id = auth.uid();
select t.ok(household = 'alone', 'an optional answer still saves')
from public.profiles where id = auth.uid();

select public.complete_profile_details();

insert into t.kv (k, v)
select 'walker_completed', profile_details_completed_at::text
from public.profiles where id = auth.uid();

select t.ok(
  profile_details_completed_at <= now()
  and profile_details_completed_at > now() - interval '1 minute',
  'the stamp is the server clock'
) from public.profiles where id = auth.uid();

select public.complete_profile_details();
select t.ok(
  profile_details_completed_at::text = (select v from t.kv where k = 'walker_completed'),
  'finishing again keeps the first stamp'
) from public.profiles where id = auth.uid();

reset role;
select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select public.complete_profile_details();

reset role;
select t.ok(
  (select profile_details_completed_at::text from public.profiles where id = '11111111-1111-4111-8111-111111111111')
    = (select v from t.kv where k = 'walker_completed'),
  'another account cannot move the first stamp'
);
select t.ok(
  (select profile_details_completed_at from public.profiles where id = '33333333-3333-4333-8333-333333333333') is not null,
  'the caller stamps only their own row'
);
