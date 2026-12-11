-- Reports are a chosen reason, and that reason orders the queue.
-- hide_and_ban_user takes one account's suggestions, reviews and photos
-- out of public view and stops it posting.

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestions (name, address, reason, locale, share_now)
  values ('静かな入江', '佐渡', 'Evening water, no road to it.', 'ja', true);
insert into place_reviews (place_id, body)
  values (t.place('shukunegi'), 'A short note about the harbour.');
insert into memories (kind, place_id, note, mood, remembered_on, date_precision, visibility, shows_words)
  values ('past', t.place('shukunegi'), 'A walk.', 'moved', '2019-08-12', 'day', 'public', true);
insert into memories (kind, place_id, note, mood, remembered_on, date_precision, visibility)
  values ('past', t.place('shukunegi'), 'Kept to myself.', 'moved', '2019-08-12', 'day', 'private');
reset role;

insert into t.kv select 'cove', id::text from place_suggestions where name = '静かな入江';
insert into t.kv select 'note', id::text from place_reviews where body = 'A short note about the harbour.';
insert into t.kv select 'memory', id::text from memories where note = 'A walk.';

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestion_photos (suggestion_id, storage_path, width, height, position)
  values (
    (select v::uuid from t.kv where k = 'cove'),
    '11111111-1111-4111-8111-111111111111/' || (select v from t.kv where k = 'cove') || '/a.jpg',
    800, 600, 0
  );
insert into place_suggestion_photos (suggestion_id, storage_path, width, height, position)
  values (
    (select v::uuid from t.kv where k = 'cove'),
    '11111111-1111-4111-8111-111111111111/' || (select v from t.kv where k = 'cove') || '/rejected.jpg',
    800, 600, 1
  );
insert into memory_photos (memory_id, storage_path, width, height, position)
  values (
    (select v::uuid from t.kv where k = 'memory'),
    'm/' || (select v from t.kv where k = 'memory') || '/a.jpg',
    800, 600, 0
  );
reset role;
insert into t.kv select 'cove_photo', id::text from place_suggestion_photos
  where storage_path = '11111111-1111-4111-8111-111111111111/' || (select v from t.kv where k = 'cove') || '/a.jpg';
insert into t.kv select 'rejected_photo', id::text from place_suggestion_photos
  where storage_path = '11111111-1111-4111-8111-111111111111/' || (select v from t.kv where k = 'cove') || '/rejected.jpg';
update place_suggestion_photos
  set review_status = 'approved', public_path = 'suggestions/' || (select v from t.kv where k = 'cove') || '/a.jpg'
  where id = (select v::uuid from t.kv where k = 'cove_photo');
update place_suggestion_photos
  set review_status = 'rejected'
  where id = (select v::uuid from t.kv where k = 'rejected_photo');
insert into storage.objects (bucket_id, name)
values (
  'community-media',
  'suggestions/' || (select v from t.kv where k = 'cove') || '/' || (select v from t.kv where k = 'rejected_photo') || '.jpg'
);

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
select t.fails_with(
  $$select report_content('suggestion', (select v::uuid from t.kv where k = 'cove'), 'spam')$$,
  '42501', 'own_content', 'the author cannot report their own suggestion'
);
reset role;

select t.as_user('22222222-2222-4222-8222-222222222222');
set role authenticated;
select t.fails_with(
  $$select report_content('suggestion', (select v::uuid from t.kv where k = 'cove'), 'nope')$$,
  '22023', 'bad_report', 'a report reason has to be one of the four'
);
select report_content('suggestion', (select v::uuid from t.kv where k = 'cove'), 'wrong_place');
select report_content('review', (select v::uuid from t.kv where k = 'note'), 'personal_info');
select report_content('suggestion', (select v::uuid from t.kv where k = 'cove'), 'spam');
reset role;
select t.ok(
  (select reason = 'personal_info' from content_reports where target_kind = 'review'),
  'a review can be reported for personal information'
);
select t.ok(
  (select count(*) = 1 from content_reports where target_kind = 'suggestion' and reason = 'spam'),
  'reporting again replaces the reason; it does not add a second row'
);

update public.profiles set role = 'admin' where id = '33333333-3333-4333-8333-333333333333';
update public.profiles set role = 'admin' where id = '22222222-2222-4222-8222-222222222222';
select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.ok(
  (select target_kind = 'review' and top_reason = 'personal_info' and priority = 1
   from admin_reports() limit 1),
  'personal information is ahead of a wrong place'
);
select t.fails_with(
  $$select hide_and_ban_user('33333333-3333-4333-8333-333333333333')$$,
  '42501', 'cannot_ban_self', 'an admin cannot freeze their own account'
);
select t.fails_with(
  $$select hide_and_ban_user('22222222-2222-4222-8222-222222222222')$$,
  '42501', 'cannot_ban_admin', 'an admin account cannot be frozen'
);
select t.ok(
  (select count(*) = 1 from place_public_memories(t.place('shukunegi')) where note = 'A walk.'),
  'the place shows the public memory'
);
select hide_and_ban_user('11111111-1111-4111-8111-111111111111');
reset role;
update public.profiles set role = 'user' where id = '22222222-2222-4222-8222-222222222222';

select t.ok((select banned_at is not null from profiles where id = '11111111-1111-4111-8111-111111111111'), 'the account is frozen');
select t.ok((select status = 'hidden' from place_suggestions where name = '静かな入江'), 'the suggestion is hidden');
select t.ok((select status = 'hidden' from place_reviews where body = 'A short note about the harbour.'), 'the review is hidden');
select t.ok(
  (select status = 'hidden' and public_path is null from place_suggestion_photos where id = (select v::uuid from t.kv where k = 'cove_photo')),
  'the suggestion photo is hidden and no longer linked'
);
select t.ok(
  (select status = 'hidden' from memory_photos where memory_id = (select v::uuid from t.kv where k = 'memory')),
  'the memory photo is hidden'
);
select t.ok(
  (select count(*) = 0 from community_suggestions() where name = '静かな入江'),
  'Community no longer lists the hidden suggestion'
);
select t.ok(
  (select count(*) = 0 from shared_memory_photos(t.place('shukunegi')) where memory_id = (select v::uuid from t.kv where k = 'memory')),
  'the place no longer shows the hidden photograph'
);
select t.ok(
  (select visibility = 'private' from memories where note = 'A walk.'),
  'a public memory is private while the account is frozen'
);
select t.ok(
  (select visibility = 'private' and visibility_held is null from memories where note = 'Kept to myself.'),
  'a private memory is not marked for restoring'
);
select t.ok(
  (select count(*) = 0 from place_public_memories(t.place('shukunegi')) where note = 'A walk.'),
  'the place no longer shows that memory'
);

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select t.ok(
  (select count(*) = 1 from admin_reports() where target_id = (select v::uuid from t.kv where k = 'cove')),
  'a report stays in the queue while the account is frozen'
);
select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
select t.fails_with(
  $$update memories set visibility = 'public' where note = 'A walk.'$$,
  '42501', 'account_banned', 'a frozen account cannot publish a memory'
);
reset role;
update place_suggestion_photos set status = 'visible' where id = (select v::uuid from t.kv where k = 'rejected_photo');

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select restore_hidden_user('11111111-1111-4111-8111-111111111111');
reset role;
select t.ok((select status = 'open' from place_suggestions where name = '静かな入江'), 'the suggestion returns to the stage it had');
select t.ok((select status = 'visible' from place_reviews where body = 'A short note about the harbour.'), 'the review is visible again');
select t.ok(
  (select status = 'visible' and review_status = 'approved' and public_path is null from place_suggestion_photos where id = (select v::uuid from t.kv where k = 'cove_photo')),
  'the hidden photo is visible again; its review stays approved and the link stays empty without a stored copy'
);
select t.ok(
  (select status = 'visible' and review_status = 'rejected' and public_path is null from place_suggestion_photos where id = (select v::uuid from t.kv where k = 'rejected_photo')),
  'a rejected photo that was not hidden stays rejected'
);
select t.ok(
  (select status = 'visible' from memory_photos where memory_id = (select v::uuid from t.kv where k = 'memory')),
  'the memory photo is visible again'
);
select t.ok(
  (select visibility = 'public' and visibility_held is null from memories where note = 'A walk.'),
  'the memory is public again'
);
select t.ok(
  (select visibility = 'private' from memories where note = 'Kept to myself.'),
  'a private memory was not published by the restore'
);
select t.ok(
  (select count(*) = 1 from place_public_memories(t.place('shukunegi')) where note = 'A walk.'),
  'the place shows the memory again'
);
select t.ok(
  (select count(*) = 1 from community_suggestions() where name = '静かな入江'),
  'Community lists the suggestion again'
);
select t.ok((select banned_at is not null from profiles where id = '11111111-1111-4111-8111-111111111111'), 'restoring content does not lift the freeze');

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
select t.fails_with(
  $$insert into place_suggestions (name, address, reason) values ('Another', 'Sado', 'Still writing.')$$,
  '42501', 'account_banned', 'a frozen account cannot suggest again'
);
reset role;

select t.as_user('33333333-3333-4333-8333-333333333333');
set role authenticated;
select lift_user_ban('11111111-1111-4111-8111-111111111111');
reset role;
select t.ok((select banned_at is null from profiles where id = '11111111-1111-4111-8111-111111111111'), 'the freeze is lifted');

select t.as_user('11111111-1111-4111-8111-111111111111');
set role authenticated;
insert into place_suggestions (name, address, reason) values ('Another', 'Sado', 'Still writing.');
reset role;
select t.ok((select count(*) = 1 from place_suggestions where name = 'Another'), 'a lifted account can suggest again');

select t.as_user('22222222-2222-4222-8222-222222222222');
set role authenticated;
select t.fails_with(
  $$select hide_and_ban_user('33333333-3333-4333-8333-333333333333')$$,
  '42501', 'not_admin', 'a reader cannot freeze an account'
);
select t.fails_with(
  $$select restore_hidden_user('11111111-1111-4111-8111-111111111111')$$,
  '42501', 'not_admin', 'a reader cannot restore hidden content'
);
select t.fails_with(
  $$select lift_user_ban('11111111-1111-4111-8111-111111111111')$$,
  '42501', 'not_admin', 'a reader cannot lift a freeze'
);
reset role;
