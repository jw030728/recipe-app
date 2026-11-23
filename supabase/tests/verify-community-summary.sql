-- Read-only operational checks. Does not prove A/B isolation; use the isolated tests and UI accounts too.
select p.proname,p.prosecdef,p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='community_summaries';
select has_function_privilege('anon','public.community_summaries(uuid[])','execute') as anon_execute,has_function_privilege('authenticated','public.community_summaries(uuid[])','execute') as authenticated_execute;
select public.community_summaries('{}'::uuid[]) = '[]'::jsonb as empty_batch;
