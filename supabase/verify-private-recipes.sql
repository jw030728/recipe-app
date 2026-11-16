-- Read-only operational checks after applying 20261116120000_private_recipes.sql.
select to_regclass('public.user_recipes') as recipes_table;
select relrowsecurity from pg_class where oid='public.user_recipes'::regclass;
select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies
 where (schemaname='public' and tablename='user_recipes') or (schemaname='storage' and policyname like 'recipe_photo_%');
select id,public,file_size_limit,allowed_mime_types from storage.buckets where id='recipe-photos';
select tgname from pg_trigger where tgrelid='public.user_recipes'::regclass and not tgisinternal;
-- Any pre-existing permissive storage policies applying broadly to authenticated/anon
-- must be reviewed: PostgreSQL ORs permissive policies. Never enable a public bucket.
select policyname,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects';
