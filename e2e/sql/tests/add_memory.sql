-- Add a memory: own places, unplaced entries, review before anything is
-- public, the separate consent for ideas, limits, reports and staff reads.
-- walker 1111… writes; returning 3333… is someone else; 2222… becomes staff.

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;

-- A memory with no place yet, and one at a place of their own.
insert into memories (id, kind, note) values ('aaaaaaaa-0000-4000-8000-000000000001', 'past', 'somewhere, later');
select t.ok((select count(*) from memories where id = 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'a memory may have no place yet');
select t.fails(
  $$insert into memories (id, kind) values ('aaaaaaaa-0000-4000-8000-000000000001', 'past')$$,
  '23505', 'a retried save cannot make a second memory'
);
insert into user_places (id, name, latitude, longitude) values ('bbbbbbbb-0000-4000-8000-000000000001', '小さな浜', 38.01, 138.25);
insert into memories (id, kind, user_place_id, place_label) values ('aaaaaaaa-0000-4000-8000-000000000002', 'past', 'bbbbbbbb-0000-4000-8000-000000000001', '小さな浜');
select t.fails(
  format($$insert into memories (kind, place_id, user_place_id) values ('past', %L, 'bbbbbbbb-0000-4000-8000-000000000001')$$, t.place('shukunegi')),
  '23514', 'a memory is at one place, not two'
);

-- A shared diary at a LINKA place, words included.
insert into memories (id, kind, place_id, note, visibility, share_note)
  values ('aaaaaaaa-0000-4000-8000-000000000003', 'past', t.place('shukunegi'), 'narrow lanes', 'public', true);
insert into memory_photos (memory_id, storage_path, width, height)
  values ('aaaaaaaa-0000-4000-8000-000000000003', 'm/aaaaaaaa-0000-4000-8000-000000000003/one.jpg', 800, 600);
select t.ok((select review_status from memories where id = 'aaaaaaaa-0000-4000-8000-000000000003') = 'pending', 'a shared memory waits for review');
select t.fails(
  $$update memories set review_status = 'approved' where id = 'aaaaaaaa-0000-4000-8000-000000000003'$$,
  '42501', 'its author cannot approve it'
);
select t.fails(
  $$insert into memories (kind, place_label, review_status) values ('past', 'x', 'approved')$$,
  '42501', 'nor create an approved one'
);

-- An idea, not agreed to by default.
insert into memory_ideas (memory_id, body) values ('aaaaaaaa-0000-4000-8000-000000000003', 'an English sign would help');
select t.ok((select not share_consent and consented_at is null from memory_ideas where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003'), 'sharing an idea is not pre-selected');
select t.fails(
  $$update memory_ideas set consented_at = now()$$, '42501', 'the consent time is the server''s'
);

-- A recorded photograph's name cannot be given new bytes.
select t.ok(memory_photo_is_recorded('m/aaaaaaaa-0000-4000-8000-000000000003/one.jpg'), 'a recorded name is known');
select t.fails(
  $$insert into storage.objects (bucket_id, name) values ('memory-photos', 'm/aaaaaaaa-0000-4000-8000-000000000003/one.jpg')$$,
  '42501', 'an approved photograph cannot be replaced under its name'
);

-- Twelve photographs and no more.
insert into memory_photos (memory_id, storage_path, width, height, position)
  select 'aaaaaaaa-0000-4000-8000-000000000001', 'm/aaaaaaaa-0000-4000-8000-000000000001/' || n || '.jpg', 10, 10, n
  from generate_series(1, 12) n;
select t.fails_with(
  $$insert into memory_photos (memory_id, storage_path, width, height) values ('aaaaaaaa-0000-4000-8000-000000000001', 'm/aaaaaaaa-0000-4000-8000-000000000001/13.jpg', 10, 10)$$,
  'P0001', 'photo_limit', 'a thirteenth photograph is refused'
);
select t.fails($$select * from admin_place_ideas()$$, '42501', 'an ordinary account cannot read ideas');
select t.fails($$select * from admin_review_queue()$$, '42501', 'nor the review queue');
reset role;

-- Someone else sees none of it.
select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.ok((select count(*) from memories where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'another account reads no memory');
select t.ok((select count(*) from user_places) = 0, 'nor their places');
select t.ok((select count(*) from memory_ideas) = 0, 'nor their ideas');
select t.fails(
  $$insert into memories (kind, user_place_id) values ('past', 'bbbbbbbb-0000-4000-8000-000000000001')$$,
  '42501', 'and cannot attach to their place'
);
select t.fails(
  $$insert into memory_ideas (memory_id, body) values ('aaaaaaaa-0000-4000-8000-000000000001', 'x')$$,
  '42501', 'or write an idea on their memory'
);
reset role;

select t.as_user(null);
set role anon;
select t.ok((select count(*) from place_traveller_memories(t.place('shukunegi'))) = 0, 'unreviewed: not on the place');
select t.ok((select count(*) from shared_memory_photos(t.place('shukunegi'))) = 0, 'unreviewed: no photograph either');
select t.ok(not memory_photo_is_shared('m/aaaaaaaa-0000-4000-8000-000000000003/one.jpg'), 'unreviewed: its file cannot be signed');
select t.fails($$select * from memories$$, '42501', 'anon cannot read memory rows');
select t.fails($$select * from memory_ideas$$, '42501', 'anon cannot read ideas');
select t.fails($$select * from user_places$$, '42501', 'anon cannot read own places');
select t.fails($$select memory_photo_is_submitted('x')$$, '42501', 'anon has no staff check');
select record_place_view(t.place('shukunegi'));
select record_place_view(t.place('shukunegi'));
reset role;
select t.ok((select views from place_view_counts where place_id = t.place('shukunegi')) = 2, 'views are counted');
select t.ok((select count(*) from visits) = (select count(*) from visits where user_id <> '33333333-3333-4333-8333-333333333333'), 'a view is not a visit');

-- Staff approve; only then is it public, and without its author.
update profiles set role = 'admin' where id = '22222222-2222-4222-8222-222222222222';
select t.as_user('22222222-2222-4222-8222-222222222222');
set role authenticated;
select t.ok((select count(*) from admin_review_queue() where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003') = 1, 'staff see the submitted memory');
select t.ok(memory_photo_is_submitted('m/aaaaaaaa-0000-4000-8000-000000000003/one.jpg'), 'staff may look at its photograph');
select t.ok(not memory_photo_is_submitted('m/aaaaaaaa-0000-4000-8000-000000000001/1.jpg'), 'but not at a private one');
select t.ok((select count(*) from admin_place_ideas()) = 0, 'an idea without consent is not listed');
select t.fails_with(
  $$select admin_review_memory('aaaaaaaa-0000-4000-8000-000000000003', true, '2000-01-01')$$,
  'P0001', 'not_reviewable', 'content changed since it was seen cannot be approved'
);
select admin_review_memory(memory_id, true, submitted_at) from admin_review_queue() where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003';
reset role;

select t.as_user(null);
set role anon;
select t.ok((select note from place_traveller_memories(t.place('shukunegi'))) = 'narrow lanes', 'approved: words and photograph on the place');
select t.ok((select jsonb_array_length(photos) from place_traveller_memories(t.place('shukunegi'))) = 1, 'with its photograph');
reset role;

-- The idea's consent is separate from sharing the diary, and withdrawable.
select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
update memory_ideas set share_consent = true where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003';
select t.ok((select consented_at is not null from memory_ideas where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003'), 'consent is stamped');
-- Changing the words or adding a photograph sends it back to review.
update memories set note = 'narrow lanes, edited' where id = 'aaaaaaaa-0000-4000-8000-000000000003';
select t.ok((select review_status from memories where id = 'aaaaaaaa-0000-4000-8000-000000000003') = 'pending', 'edited words are reviewed again');
reset role;
select t.as_user('22222222-2222-4222-8222-222222222222');
set role authenticated;
select t.ok((select idea from admin_place_ideas()) = 'an English sign would help', 'the consented idea is listed with its place');
select t.ok((select place_slug from admin_place_ideas()) = 'shukunegi', 'by place');
select admin_review_memory(memory_id, true, submitted_at) from admin_review_queue() where memory_id = 'aaaaaaaa-0000-4000-8000-000000000003';
reset role;
select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into memory_photos (memory_id, storage_path, width, height)
  values ('aaaaaaaa-0000-4000-8000-000000000003', 'm/aaaaaaaa-0000-4000-8000-000000000003/two.jpg', 800, 600);
select t.ok((select review_status from memories where id = 'aaaaaaaa-0000-4000-8000-000000000003') = 'pending', 'a new photograph is reviewed again');

-- Reports: filed by an account, read by staff only, rate limited.
insert into content_reports (place_id, kind, body) values (t.place('shukunegi'), 'correction', 'the hours changed');
select t.fails($$select * from content_reports$$, '42501', 'a reporter cannot read reports back');
insert into content_reports (kind, body) select 'other', 'n' || n from generate_series(1, 9) n;
select t.fails($$insert into content_reports (kind, body) values ('other', 'eleventh')$$, 'PT429', 'reports are rate limited');

-- Deleting the memory takes its idea with it.
delete from memories where id = 'aaaaaaaa-0000-4000-8000-000000000003';
select t.ok((select count(*) from memory_ideas) = 0, 'a deleted memory leaves no idea behind');
-- Deleting an own place leaves the memory, still named, with no point.
delete from user_places where id = 'bbbbbbbb-0000-4000-8000-000000000001';
select t.ok((select user_place_id is null and place_label = '小さな浜' from memories where id = 'aaaaaaaa-0000-4000-8000-000000000002'), 'the memory keeps the name');
reset role;

-- Visits are untouched by all of the above.
select t.ok((select count(*) from visits where user_id = '11111111-1111-4111-8111-111111111111') = 0, 'adding memories checked nobody in');

-- Leave nothing the down-migration must refuse over, except the past entries
-- the harness removes itself.
delete from content_reports;
delete from memory_ideas;
delete from user_places;
