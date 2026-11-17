create function public.recipe_is_public(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.user_recipes where id=p_id and visibility='public')$$;
revoke all on function public.recipe_is_public(uuid) from public;
grant execute on function public.recipe_is_public(uuid) to anon,authenticated;
create table public.recipe_likes(user_id uuid not null references auth.users on delete cascade,recipe_id uuid not null references public.user_recipes on delete cascade,created_at timestamptz not null default now(),primary key(user_id,recipe_id));
create table public.community_saves(user_id uuid not null references auth.users on delete cascade,recipe_id uuid not null references public.user_recipes on delete cascade,created_at timestamptz not null default now(),primary key(user_id,recipe_id));
create table public.recipe_comments(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users on delete cascade,recipe_id uuid not null references public.user_recipes on delete cascade,body text not null check(length(btrim(body)) between 1 and 1000 and body ~ '[^[:space:]]'),created_at timestamptz not null default now());
create index recipe_likes_recipe on public.recipe_likes(recipe_id);
create index community_saves_recipe on public.community_saves(recipe_id);
create index recipe_comments_page on public.recipe_comments(recipe_id,created_at,id);
do $$declare t text;begin foreach t in array array['recipe_likes','community_saves','recipe_comments'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant select,insert,delete on public.%I to authenticated',t);
 execute format('create policy own_read on public.%I for select to authenticated using(user_id=(select auth.uid()) and public.recipe_is_public(recipe_id))',t);
 execute format('create policy own_insert on public.%I for insert to authenticated with check(user_id=(select auth.uid()) and public.recipe_is_public(recipe_id))',t);
 execute format('create policy own_delete on public.%I for delete to authenticated using(user_id=(select auth.uid()) and public.recipe_is_public(recipe_id))',t);
end loop;end$$;
-- Lock parent through the write transaction: publication changes cannot race inserts.
create function public.guard_interaction() returns trigger language plpgsql security definer set search_path='' as $$begin
 perform 1 from public.user_recipes where id=new.recipe_id and visibility='public' for share;
 if not found then raise check_violation using message='Recipe unavailable';end if;
 if tg_table_name='community_saves' and exists(select 1 from public.user_recipes where id=new.recipe_id and user_id=new.user_id) then raise check_violation using message='Own recipes belong in My recipes';end if;
 return new;end$$;
create trigger guard_like before insert on public.recipe_likes for each row execute function public.guard_interaction();
create trigger guard_save before insert on public.community_saves for each row execute function public.guard_interaction();
create trigger guard_comment before insert on public.recipe_comments for each row execute function public.guard_interaction();
create function public.community_state(p_id uuid,p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$declare result jsonb;begin
 if not public.recipe_is_public(p_id) then return null;end if;
 select jsonb_build_object('likes',(select count(*) from public.recipe_likes where recipe_id=p_id),'liked',exists(select 1 from public.recipe_likes where recipe_id=p_id and user_id=auth.uid()),'saved',exists(select 1 from public.community_saves where recipe_id=p_id and user_id=auth.uid()),'ownRecipe',exists(select 1 from public.user_recipes where id=p_id and user_id=auth.uid()),'comments',coalesce((select jsonb_agg(x.doc order by x.created_at,x.id) from (select c.id,c.created_at,jsonb_build_object('id',c.id,'body',c.body,'createdAt',c.created_at,'author',coalesce(nullif(btrim(p.display_name),''),'한끼 요리사'),'mine',c.user_id=auth.uid()) doc from public.recipe_comments c left join public.profiles p on p.user_id=c.user_id where c.recipe_id=p_id order by c.created_at,c.id limit 20 offset greatest(0,least(p_offset,100000))) x),'[]'::jsonb)) into result;
 return result;end$$;
create function public.community_write(p_id uuid,p_action text,p_body text default '',p_comment uuid default null) returns void language plpgsql security definer set search_path='' as $$declare uid uuid:=auth.uid();begin
 if uid is null then raise insufficient_privilege;end if;
 perform 1 from public.user_recipes where id=p_id and visibility='public' for share;
 if not found then raise insufficient_privilege;end if;
 case p_action
 when 'like' then insert into public.recipe_likes(user_id,recipe_id) values(uid,p_id) on conflict do nothing;
 when 'unlike' then delete from public.recipe_likes where user_id=uid and recipe_id=p_id;
 when 'save' then insert into public.community_saves(user_id,recipe_id) values(uid,p_id) on conflict do nothing;
 when 'unsave' then delete from public.community_saves where user_id=uid and recipe_id=p_id;
 when 'comment' then insert into public.recipe_comments(user_id,recipe_id,body) values(uid,p_id,btrim(p_body));
 when 'delete-comment' then delete from public.recipe_comments where id=p_comment and recipe_id=p_id and user_id=uid;
 else raise check_violation;end case;end$$;
create function public.saved_community_recipes(p_offset integer default 0) returns table(id uuid,document jsonb,author_name text,public_photo_path text,published_at timestamptz,updated_at timestamptz) language sql stable security definer set search_path='' as $$
select r.id,public.public_recipe_document(r.document),coalesce(nullif(btrim(p.display_name),''),'한끼 요리사'),r.public_photo_path,r.published_at,r.updated_at from public.community_saves s join public.user_recipes r on r.id=s.recipe_id left join public.profiles p on p.user_id=r.user_id where s.user_id=auth.uid() and r.visibility='public' order by s.created_at desc,r.id limit 24 offset greatest(0,least(p_offset,100000))$$;
revoke all on function public.community_state(uuid,integer),public.community_write(uuid,text,text,uuid),public.saved_community_recipes(integer) from public;
grant execute on function public.community_state(uuid,integer) to anon,authenticated;
grant execute on function public.community_write(uuid,text,text,uuid),public.saved_community_recipes(integer) to authenticated;
