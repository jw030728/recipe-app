-- Read-only operational checks. Run AFTER the migration; no production data is changed.
-- Structural checks do not prove end-user RLS behavior. Use the isolated test suite
-- and two dedicated test accounts for functional acceptance.
select p.proname,p.prosecdef,p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
 ('begin_recipe_import','end_recipe_import','valid_recipe_import_source','guard_imported_recipe');
select c.relrowsecurity as rate_table_rls,
 has_table_privilege('anon','public.recipe_import_limits','select') as anon_read,
 has_table_privilege('authenticated','public.recipe_import_limits','select') as user_read,
 has_table_privilege('authenticated','public.recipe_import_limits','insert') as user_insert,
 has_table_privilege('authenticated','public.recipe_import_limits','update') as user_update,
 has_table_privilege('authenticated','public.recipe_import_limits','delete') as user_delete
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='recipe_import_limits';
-- Expected: rate_table_rls=true; all direct access=false.
select has_function_privilege('anon','public.begin_recipe_import()','execute') as anon_execute,
 has_function_privilege('authenticated','public.begin_recipe_import()','execute') as user_execute,
 has_function_privilege('anon','public.end_recipe_import(uuid)','execute') as anon_cleanup,
 has_function_privilege('authenticated','public.end_recipe_import(uuid)','execute') as user_cleanup;
-- Expected: false,true,false,true. Functions operate on auth.uid() only.
select tgname,tgenabled from pg_trigger
where tgrelid='public.user_recipes'::regclass and tgname='guard_imported_recipe';
select conname,pg_get_constraintdef(oid) as definition from pg_constraint
where conrelid='public.user_recipes'::regclass and conname='recipe_document';
select count(*) as imported_recipes_incorrectly_public
from public.user_recipes where document ? 'source' and visibility<>'private';
-- Expected: 0. No user IDs, private recipe documents or URLs are output here.
