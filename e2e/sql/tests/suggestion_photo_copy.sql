-- A public suggestion's photo can be copied to community-media by its proposer
-- (and only then). Regression: the policy once read the suggestion's own
-- `name` column instead of the file path, refusing every copy.

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestions (name, address, reason, locale, share_now)
  values ('たらい舟の港', '佐渡市小木町', 'Rowing a tub boat.', 'ja', true);
insert into place_suggestions (name, address, reason, locale)
  values ('LINKAだけに', '佐渡市小木町', 'Only for LINKA.', 'ja');
reset role;
insert into t.kv select 'shared', id::text from place_suggestions where name = 'たらい舟の港';
insert into t.kv select 'private', id::text from place_suggestions where name = 'LINKAだけに';

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestion_photos (suggestion_id, storage_path, width, height, position)
  values ((select v::uuid from t.kv where k = 'shared'), '11111111-1111-4111-8111-111111111111/' || (select v from t.kv where k = 'shared') || '/a.jpg', 800, 600, 0);
insert into storage.objects (bucket_id, name)
  values ('community-media', 'suggestions/' || (select v from t.kv where k = 'shared') || '/a.jpg');
select t.ok(true, 'the proposer copies a photo of their public suggestion to community-media');
select public.publish_own_suggestion_photo(
  (select id from place_suggestion_photos where suggestion_id = (select v::uuid from t.kv where k = 'shared')),
  'suggestions/' || (select v from t.kv where k = 'shared') || '/a.jpg'
);
select t.ok(
  (select review_status = 'approved' and public_path is not null from place_suggestion_photos where suggestion_id = (select v::uuid from t.kv where k = 'shared')),
  'and it is public at once'
);
select t.fails(
  $$insert into storage.objects (bucket_id, name) values ('community-media', 'suggestions/' || (select v from t.kv where k = 'private') || '/b.jpg')$$,
  '42501', 'not for a LINKA-only suggestion'
);
select t.fails(
  $$insert into storage.objects (bucket_id, name) values ('community-media', 'elsewhere/' || (select v from t.kv where k = 'shared') || '/c.jpg')$$,
  '42501', 'only under suggestions/'
);
reset role;

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.fails(
  $$insert into storage.objects (bucket_id, name) values ('community-media', 'suggestions/' || (select v from t.kv where k = 'shared') || '/d.jpg')$$,
  '42501', 'another account may not add to it'
);
reset role;
