-- After the down-migration: the schema is as it was before.
select t.ok(to_regclass('public.user_places') is null, 'own places are gone');
select t.ok(to_regclass('public.memory_ideas') is null, 'ideas are gone');
select t.ok(not exists (select 1 from information_schema.columns where table_name = 'memories' and column_name = 'review_status'), 'memories lost the new columns');
select t.ok(exists (select 1 from pg_constraint where conname = 'memories_past_has_where'), 'the old place rule is back');
select t.ok(to_regprocedure('public.shared_memory_photos(uuid)') is not null, 'the place photographs still read');
select t.ok((select count(*) from pg_policies where tablename = 'memories' and policyname in ('Users create past journal entries', 'Users update own memories')) = 2, 'the policies are back');
