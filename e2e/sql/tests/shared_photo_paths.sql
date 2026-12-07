-- A memory photograph stays with its author.
-- walker 1111… stores one file under m/<memory id>/ and one under the account id.

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
select 1 from record_touch('e2eTokiGate000000001');
select 1 from record_touch('e2eKinzanGate0000003');
insert into memories (visit_id, place_id)
  select id, place_id from visits where user_id = '11111111-1111-4111-8111-111111111111';
insert into memory_photos (memory_id, storage_path, width, height, position)
  select id, 'm/' || id || '/one.jpg', 800, 600, 0
  from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('toki-no-mori');
insert into memory_photos (memory_id, storage_path, width, height, position)
  select id, 'm/' || id || '/two.jpg', 800, 600, 0
  from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('sado-kinzan');
insert into memory_photos (memory_id, storage_path, width, height, position)
  select id, user_id::text || '/' || id || '/old.jpg', 800, 600, 1
  from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('toki-no-mori');
select t.ok(
  memory_photo_folder_owned('m/' || id || '/one.jpg'),
  'the author may store a photograph under its memory'
) from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('toki-no-mori');
insert into storage.objects (bucket_id, name)
  select 'memory-photos', 'm/' || id || '/one.jpg'
  from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('toki-no-mori');
insert into storage.objects (bucket_id, name)
  select 'memory-photos', 'm/' || id || '/two.jpg'
  from memories where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('sado-kinzan');
update memories set visibility = 'public' where place_id = t.place('toki-no-mori');
select t.ok(
  (select visibility from memories where place_id = t.place('toki-no-mori')) = 'public',
  'the author may offer this memory photographs to the place'
);
reset role;
insert into t.kv
  select 'toki_memory', id::text from memories
  where user_id = '11111111-1111-4111-8111-111111111111' and place_id = t.place('toki-no-mori');

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.ok(
  not memory_photo_folder_owned('m/' || (select v from t.kv where k = 'toki_memory') || '/one.jpg'),
  'another account may not store under that memory'
);
select t.fails(
  format(
    $$insert into memory_photos (memory_id, storage_path, width, height) values (%L, %L, 10, 10)$$,
    (select v from t.kv where k = 'toki_memory'),
    'm/' || (select v from t.kv where k = 'toki_memory') || '/stolen.jpg'
  ),
  '42501',
  'another account cannot attach a photograph to that memory'
);
select t.ok(
  (select count(*) from storage.objects where name like 'm/%/one.jpg') = 1,
  'another account can read a photograph that was offered'
);
select t.ok(
  (select count(*) from storage.objects where name like 'm/%/two.jpg') = 0,
  'another account cannot read a private photograph'
);
reset role;

select t.as_user(null);
set role anon;
select t.ok(
  (select count(*) from shared_memory_photos(t.place('toki-no-mori'))) = 1,
  'a guest sees the one photograph that was offered'
);
select t.ok(
  (select storage_path from shared_memory_photos(t.place('toki-no-mori'))) like 'm/%',
  'the offered path does not carry an account id'
);
select t.ok(
  (select count(*) from shared_memory_photos(t.place('sado-kinzan'))) = 0,
  'a private memory is not listed'
);
select t.ok(
  (select count(*) from storage.objects where name like 'm/%/one.jpg') = 1,
  'a guest can read a photograph that was offered'
);
select t.fails($$select storage_path from memory_photos$$, '42501', 'anon cannot read photograph rows directly');
select t.fails(
  $$select memory_photo_folder_owned('m/x/y.jpg')$$,
  '42501',
  'anon cannot ask who owns a memory folder'
);
reset role;

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
select t.ok((select count(*) from memory_photos) = 3, 'the author still sees the account-keyed photograph');
reset role;
