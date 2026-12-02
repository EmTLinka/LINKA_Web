-- A place idea stays with its author. Publishing the diary does not publish it.
-- The insert below is the one the journal form sends, including a photograph.

select t.ok(has_column_privilege('authenticated', 'public.memories', 'idea', 'INSERT'), 'idea can be inserted');
select t.ok(has_column_privilege('authenticated', 'public.memories', 'idea', 'UPDATE'), 'idea can be updated');
select t.ok(has_column_privilege('authenticated', 'public.memories', 'kind', 'INSERT'), 'a past entry can set kind');
select t.ok(has_column_privilege('authenticated', 'public.memories', 'place_label', 'INSERT'), 'a past entry can set its own place words');
select t.ok(has_column_privilege('authenticated', 'public.memories', 'visibility', 'INSERT'), 'visibility can be inserted');
select t.ok(not has_column_privilege('authenticated', 'public.memories', 'user_id', 'INSERT'), 'user_id stays closed');
select t.ok(not has_table_privilege('authenticated', 'public.memories', 'INSERT'), 'no table-wide insert');
select t.ok(has_column_privilege('authenticated', 'public.memory_photos', 'storage_path', 'INSERT'), 'a photograph row can be inserted');

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into memories (place_id, place_label, remembered_on, date_precision, note, mood, visibility, kind, idea)
  values (t.place('shukunegi'), null, '2019-08-12', 'day', 'Summer by the water.', 'moved', 'private', 'past', '案内板に英語があると、もっと知れそう。');
select t.ok(
  (select idea from memories where note = 'Summer by the water.') = '案内板に英語があると、もっと知れそう。',
  'the author reads the idea they wrote'
);
select t.fails(
  $$insert into memories (kind, place_label, idea) values ('past', 'somewhere', '   ')$$,
  '23514',
  'a blank idea is not stored'
);
select t.fails(
  format($$insert into memories (kind, place_label, user_id) values ('past', 'somewhere', %L)$$, '11111111-1111-4111-8111-111111111111'),
  '42501',
  'the author cannot set user_id'
);

insert into memory_photos (memory_id, storage_path, width, height, position)
  select id, 'm/' || id::text || '/summer.jpg', 1200, 800, 0
  from memories where note = 'Summer by the water.';
select t.ok(
  (select storage_path from memory_photos ph join memories m on m.id = ph.memory_id where m.note = 'Summer by the water.')
    = 'm/' || (select id::text from memories where note = 'Summer by the water.') || '/summer.jpg',
  'a photograph can be attached at m/<memory id>/'
);

insert into storage.objects (bucket_id, name)
  select 'memory-photos', 'm/' || id::text || '/summer.jpg'
  from memories where note = 'Summer by the water.';
select t.ok(
  (select count(*) from storage.objects where name like 'm/%/summer.jpg') = 1,
  'the author can upload a file at m/<memory id>/'
);

update memories set idea = '入口への小さな標識があると、見つけやすそう。' where note = 'Summer by the water.';
select t.ok(
  (select idea from memories where note = 'Summer by the water.') = '入口への小さな標識があると、見つけやすそう。',
  'the author can revise the idea'
);
select t.ok(
  (select visibility from memories where note = 'Summer by the water.') = 'private',
  'the entry is stored private'
);
update memories set visibility = 'public' where note = 'Summer by the water.';
select t.ok(
  (select visibility from memories where note = 'Summer by the water.') = 'public',
  'the author may offer the photographs without offering the idea'
);
reset role;
insert into t.kv select 'summer_path', 'm/' || id::text || '/stolen.jpg' from memories where note = 'Summer by the water.';

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.ok((select count(*) from memories where idea is not null) = 0, 'another account cannot read the idea');
select t.fails(
  format($$insert into storage.objects (bucket_id, name) values ('memory-photos', %L)$$, (select v from t.kv where k = 'summer_path')),
  '42501',
  'another account cannot upload into that memory folder'
);
update memories set idea = 'not mine';
reset role;
select t.ok(
  (select idea from memories where note = 'Summer by the water.') = '入口への小さな標識があると、見つけやすそう。',
  'nobody else can change the idea'
);

set role anon;
select t.as_user(null);
select t.fails($$select idea from memories$$, '42501', 'a guest cannot read ideas');
reset role;
