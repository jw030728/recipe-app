-- Read-only inspection after manual migration. Does not return user content.
select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' and tablename in ('recipe_likes','recipe_comments','community_saves');
select relname,relrowsecurity from pg_class where oid in ('public.recipe_likes'::regclass,'public.recipe_comments'::regclass,'public.community_saves'::regclass);
select conrelid::regclass,conname,pg_get_constraintdef(oid) from pg_constraint where conrelid in ('public.recipe_likes'::regclass,'public.recipe_comments'::regclass,'public.community_saves'::regclass);
select proname,prosecdef,proconfig,proacl from pg_proc where pronamespace='public'::regnamespace and proname in ('community_state','community_write','saved_community_recipes','recipe_is_public');
