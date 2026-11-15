-- Read-only STRUCTURE verification for the SQL Editor, not behavioral RLS proof.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname='public' and c.relname in
  ('profiles','pantry_items','saved_recipes','browser_imports','ingredient_definitions')
order by c.relname;

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname='public' and tablename in
  ('profiles','pantry_items','saved_recipes','browser_imports','ingredient_definitions')
order by tablename, policyname;

select table_name, grantee, privilege_type from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated') and table_name in
  ('profiles','pantry_items','saved_recipes','browser_imports','ingredient_definitions')
order by table_name, grantee, privilege_type;

select p.proname, p.prosecdef as security_definer, p.proconfig
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
  ('import_browser_data','normalize_pantry_item','create_user_profile','touch_profile');
