-- Read-only production inspection after manual migration; no user data is printed.
select column_name, data_type from information_schema.columns
where table_schema='public' and table_name='user_recipes'
and column_name in ('visibility','published_at','public_photo_path');
select relname, relrowsecurity from pg_class where oid in
('public.user_recipes'::regclass,'public.recipe_public_media'::regclass,'public.profiles'::regclass);
select schemaname,tablename,policyname,roles,cmd,qual,with_check from pg_policies
where (schemaname='public' and tablename in ('user_recipes','recipe_public_media','profiles'))
 or (schemaname='storage' and policyname like 'community_photo_%');
select id, public, file_size_limit, allowed_mime_types from storage.buckets
where id in ('recipe-photos','community-recipe-photos');
-- Both false. No anonymous direct table reads / no public Storage bucket.
select has_table_privilege('anon','public.user_recipes','select') as anonymous_raw_recipe_select;
-- RPC must be SECURITY DEFINER, with empty search_path, execute limited to anon/authenticated.
select proname,prosecdef,proconfig,proacl from pg_proc where oid in
('public.browse_public_recipes(uuid,text,text,text,integer)'::regprocedure,
'public.is_public_recipe_photo(text)'::regprocedure);
-- Isolated destructive fixtures belong ONLY to npm run test:db, never this inspection.
