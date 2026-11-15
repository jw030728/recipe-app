-- Real PostgreSQL RLS tests; no service_role or superuser is used for user queries.
begin;
create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %', label; end if;
raise notice 'PASS: %', label; end; $$;
create function pg_temp.denied(statement text, label text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when insufficient_privilege then raise notice 'PASS: %', label; return; end;
  raise exception 'FAIL: permission unexpectedly granted: %', label;
end; $$;

insert into auth.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
select pg_temp.assert((select count(*) = 2 from public.profiles), 'signup trigger creates profiles');
select pg_temp.assert((select bool_and(relrowsecurity) from pg_class where oid in
  ('public.profiles'::regclass,'public.pantry_items'::regclass,'public.saved_recipes'::regclass,'public.browser_imports'::regclass)), 'RLS enabled on every user table');

set local role anon;
select pg_temp.assert((select count(*) = 36 from public.ingredient_definitions), 'shared dictionary is read-only public data');
select pg_temp.denied('select * from public.profiles', 'anonymous profile read denied');
select pg_temp.denied('select * from public.pantry_items', 'anonymous pantry read denied');
select pg_temp.denied('select * from public.saved_recipes', 'anonymous saves read denied');
select pg_temp.denied('select * from public.browser_imports', 'anonymous import ledger read denied');
select pg_temp.denied($q$insert into public.saved_recipes values ('11111111-1111-4111-8111-111111111111','kimchi-rice',now())$q$, 'anonymous write denied');
select pg_temp.denied($q$select public.import_browser_data('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{}','{}')$q$, 'anonymous RPC denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.assert((select count(*) = 0 from public.profiles), 'authenticated role without user claim sees no data');
select pg_temp.denied($q$insert into public.profiles(user_id) values ('33333333-3333-4333-8333-333333333333')$q$, 'missing JWT owner cannot insert');

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select pg_temp.assert((select count(*) = 1 from public.profiles), 'owner sees only own profile');
update public.profiles set display_name='한끼 요리사' where user_id=auth.uid();
select pg_temp.assert((select display_name='한끼 요리사' from public.profiles), 'owner updates own profile');
select pg_temp.denied($q$insert into public.profiles(user_id) values ('22222222-2222-4222-8222-222222222222')$q$, 'cannot insert another user profile');
select pg_temp.denied($q$update public.profiles set user_id='22222222-2222-4222-8222-222222222222' where user_id=auth.uid()$q$, 'cannot reassign profile owner');
select pg_temp.denied($q$insert into public.ingredient_definitions values ('bad','bad','{}')$q$, 'authenticated cannot mutate shared dictionary');

insert into public.pantry_items(user_id,name) values (auth.uid(),'계란'),(auth.uid(),'돈육');
select pg_temp.assert((select name='달걀' and ingredient_id='egg' and ingredient_key='id:egg' from public.pantry_items where ingredient_key='id:egg'), 'egg alias normalized by database');
select pg_temp.assert((select name='돼지고기' from public.pantry_items where ingredient_key='id:pork'), 'pork alias normalized by database');
insert into public.pantry_items(user_id,name) values (auth.uid(),'달걀') on conflict do nothing;
select pg_temp.assert((select count(*)=2 from public.pantry_items), 'aliases cannot produce duplicates');
select pg_temp.denied($q$insert into public.pantry_items(user_id,name) values ('22222222-2222-4222-8222-222222222222','양파')$q$, 'cannot insert another user pantry');
select pg_temp.denied($q$update public.pantry_items set user_id='22222222-2222-4222-8222-222222222222' where ingredient_key='id:egg'$q$, 'cannot reassign pantry owner');
update public.pantry_items set name='양파', ingredient_key='forged', ingredient_id='egg' where ingredient_key='id:pork';
select pg_temp.assert((select name='양파' and ingredient_id='onion' from public.pantry_items where ingredient_key='id:onion'), 'owner updates pantry and cannot forge dictionary identity');

insert into public.saved_recipes(user_id,recipe_id) values (auth.uid(),'kimchi-rice');
select pg_temp.denied($q$insert into public.saved_recipes(user_id,recipe_id) values ('22222222-2222-4222-8222-222222222222','egg-toast')$q$, 'cannot insert another user save');
select pg_temp.denied($q$update public.saved_recipes set user_id='22222222-2222-4222-8222-222222222222'$q$, 'cannot reassign saved recipe owner');
update public.saved_recipes set recipe_id='egg-toast' where recipe_id='kimchi-rice';
select pg_temp.assert((select recipe_id='egg-toast' from public.saved_recipes), 'owner updates own saved record');

select public.import_browser_data('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',array['계란','달걀','돈육','나만의재료'],array['egg-toast','old-recipe-id']);
select pg_temp.assert((select count(*)=4 from public.pantry_items), 'import merges cloud and local ingredients');
select pg_temp.assert((select count(*)=2 from public.saved_recipes), 'unknown legacy recipe ID preserved without duplicates');
delete from public.saved_recipes where recipe_id='old-recipe-id';
select pg_temp.assert((public.import_browser_data('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',array['계란'],array['old-recipe-id'])->>'already_imported')::boolean, 'retry has durable idempotency ledger');
select pg_temp.assert(not exists(select 1 from public.saved_recipes where recipe_id='old-recipe-id'), 'retry cannot resurrect intentionally deleted records');
select pg_temp.denied($q$insert into public.browser_imports(user_id,import_id) values ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$q$, 'cannot spoof import ledger owner');

select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
select pg_temp.assert((select count(*)=0 from public.pantry_items), 'account B cannot read A pantry');
select pg_temp.assert((select count(*)=0 from public.saved_recipes), 'account B cannot read A saves');
select pg_temp.assert((select count(*)=0 from public.browser_imports), 'account B cannot read A import ledger');
update public.profiles set display_name='hacked' where user_id='11111111-1111-4111-8111-111111111111';
delete from public.profiles where user_id='11111111-1111-4111-8111-111111111111';
update public.pantry_items set name='hacked'; delete from public.pantry_items;
update public.saved_recipes set recipe_id='hacked'; delete from public.saved_recipes;
insert into public.pantry_items(user_id,name) values(auth.uid(),'토마토');
delete from public.pantry_items where name='토마토';
select pg_temp.assert((select count(*)=0 from public.pantry_items), 'owner can delete own pantry');
insert into public.saved_recipes(user_id,recipe_id) values(auth.uid(),'tofu-salad');
delete from public.saved_recipes where recipe_id='tofu-salad';
select pg_temp.assert((select count(*)=0 from public.saved_recipes), 'owner can delete own saves');
delete from public.profiles where user_id=auth.uid();
insert into public.profiles(user_id,display_name) values(auth.uid(),'새 이름');
select pg_temp.assert((select display_name='새 이름' from public.profiles), 'owner can delete and recreate own profile');

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select pg_temp.assert((select display_name='한끼 요리사' from public.profiles), 'B cannot update A profile');
select pg_temp.assert((select count(*)=4 from public.pantry_items), 'B cannot update or delete A pantry');
select pg_temp.assert((select recipe_id='egg-toast' from public.saved_recipes), 'B cannot update or delete A saves');

-- Fill to capacity, then prove an overflowing import rolls back both data and ledger.
insert into public.pantry_items(user_id,name) select auth.uid(), '재료' || n from generate_series(1,45) n;
do $$ begin
  begin
    perform public.import_browser_data('cccccccc-cccc-4ccc-8ccc-cccccccccccc',array['넘치는재료1','넘치는재료2'],array['must-not-appear']);
    raise exception 'FAIL: overflowing import accepted';
  exception when check_violation then raise notice 'PASS: overflowing import rejected'; end;
end; $$;
select pg_temp.assert((select count(*)=49 from public.pantry_items), 'overflow did not delete or partially write pantry');
select pg_temp.assert(not exists(select 1 from public.saved_recipes where recipe_id='must-not-appear'), 'overflow rolled back saved data');
select pg_temp.assert(not exists(select 1 from public.browser_imports where import_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 'overflow rolled back import ledger');
update public.pantry_items set name='변경한재료' where name='재료1';
select pg_temp.assert(exists(select 1 from public.pantry_items where name='변경한재료'), 'owner can rename a pantry item');
delete from public.pantry_items where name='변경한재료';
select public.import_browser_data('cccccccc-cccc-4ccc-8ccc-cccccccccccc',array['넘치는재료1','넘치는재료2'],array['must-not-appear']);
select pg_temp.assert(exists(select 1 from public.saved_recipes where recipe_id='must-not-appear'), 'retry after recovery succeeds');

update public.pantry_items set name='정원에서이름변경' where name='재료2';
select pg_temp.assert((select count(*)=50 from public.pantry_items), 'rename at full capacity does not reject or add rows');

reset role;
delete from auth.users where id='11111111-1111-4111-8111-111111111111';
select pg_temp.assert(not exists(select 1 from public.pantry_items), 'deleting Auth user cascades to private data');
rollback;
