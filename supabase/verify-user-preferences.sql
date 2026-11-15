-- Read-only STRUCTURE verification; an admin query is not behavioral RLS proof.
select c.relname,c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='user_preferences';
select policyname,roles,cmd,qual,with_check from pg_policies
where schemaname='public' and tablename='user_preferences';
select grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and table_name='user_preferences' and grantee in ('anon','authenticated');
select column_name,data_type,column_default,is_nullable from information_schema.columns
where table_schema='public' and table_name='user_preferences' order by ordinal_position;
select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.user_preferences'::regclass;
