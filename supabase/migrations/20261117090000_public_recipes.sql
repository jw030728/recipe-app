-- Manual deployment only. Existing owner tables/profiles/private Storage stay private.
alter table public.user_recipes drop constraint user_recipes_visibility_check;
alter table public.user_recipes add constraint user_recipes_visibility_check check(visibility in ('private','public'));
alter table public.user_recipes add column published_at timestamptz;
alter table public.user_recipes add column public_photo_path text;
create table public.recipe_public_media(
 path text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 recipe_id uuid not null,
 created_at timestamptz not null default now(),
 check(path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(png|jpg|webp)$'),
 check(split_part(path,'/',1)=recipe_id::text)
);
alter table public.recipe_public_media enable row level security;
revoke all on public.recipe_public_media from anon;
grant select,insert,delete on public.recipe_public_media to authenticated;
create policy public_media_owner_read on public.recipe_public_media for select to authenticated using(user_id=(select auth.uid()));
create policy public_media_owner_insert on public.recipe_public_media for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.user_recipes r where r.id=recipe_id and r.user_id=(select auth.uid())));
create policy public_media_owner_delete on public.recipe_public_media for delete to authenticated using(user_id=(select auth.uid()) and not exists(select 1 from public.user_recipes r where r.public_photo_path=path));

-- Definer functions expose only booleans / explicitly whitelisted DTOs, never private rows.
create function public.is_public_recipe_photo(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_recipes r where r.visibility='public' and r.public_photo_path=p_path)
$$;
revoke all on function public.is_public_recipe_photo(text) from public;
grant execute on function public.is_public_recipe_photo(text) to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('community-recipe-photos','community-recipe-photos',false,3145728,array['image/jpeg','image/png','image/webp']);
create policy community_photo_owner_read on storage.objects for select to authenticated using(bucket_id='community-recipe-photos' and exists(select 1 from public.recipe_public_media m where m.path=name and m.user_id=(select auth.uid())));
create policy community_photo_upload on storage.objects for insert to authenticated with check(bucket_id='community-recipe-photos' and exists(select 1 from public.recipe_public_media m where m.path=name and m.user_id=(select auth.uid())));
create policy community_photo_delete on storage.objects for delete to authenticated using(bucket_id='community-recipe-photos' and exists(select 1 from public.recipe_public_media m where m.path=name and m.user_id=(select auth.uid())) and not public.is_public_recipe_photo(name));

create function public.guard_recipe_publication() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.visibility<>'private' or new.public_photo_path is not null then raise check_violation using message='New recipes start private'; end if;
  new.published_at:=null;
 else
  if new.visibility='public' then
   if new.photo_path is not null and new.public_photo_path is null then raise check_violation using message='Prepare public photo first'; end if;
   if new.public_photo_path is not null and (new.photo_path is null or not exists(
     select 1 from public.recipe_public_media m join storage.objects o on o.name=m.path and o.bucket_id='community-recipe-photos'
     where m.path=new.public_photo_path and m.recipe_id=new.id and m.user_id=new.user_id
   )) then raise check_violation using message='Invalid public photo reference'; end if;
   if new.photo_path is distinct from old.photo_path and new.photo_path is not null and new.public_photo_path is not distinct from old.public_photo_path then
    raise check_violation using message='Replace public photo together';
   end if;
   new.published_at:=coalesce(old.published_at,now());
  else new.public_photo_path:=null; new.published_at:=old.published_at;
  end if;
 end if;
 return new;
end;
$$;
create trigger recipe_publication_guard before insert or update on public.user_recipes for each row execute function public.guard_recipe_publication();

-- Construct safe document fields even if an owner writes arbitrary extra JSON directly.
create function public.public_recipe_document(d jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('title',d->'title','description',d->'description','category',d->'category','base_servings',d->'base_servings','minutes',d->'minutes','difficulty',d->'difficulty',
 'ingredients',(select jsonb_agg(jsonb_build_object('name',v->'name','quantity',v->'quantity','unit',v->'unit','cupMl',v->'cupMl','preparation',v->'preparation','optional',v->'optional') order by n) from jsonb_array_elements(d->'ingredients') with ordinality a(v,n)),
 'steps',(select jsonb_agg(jsonb_build_object('description',v->'description','minutes',v->'minutes','heat',v->'heat','doneness',v->'doneness','caution',v->'caution') order by n) from jsonb_array_elements(d->'steps') with ordinality a(v,n)))
$$;
create function public.browse_public_recipes(p_id uuid default null,p_query text default '',p_category text default '',p_sort text default 'published',p_offset integer default 0)
 returns table(id uuid,document jsonb,author_name text,public_photo_path text,published_at timestamptz,updated_at timestamptz)
 language sql stable security definer set search_path='' as $$
 select r.id,public.public_recipe_document(r.document),coalesce(nullif(btrim(p.display_name),''),'한끼 요리사'),r.public_photo_path,r.published_at,r.updated_at
 from public.user_recipes r left join public.profiles p on p.user_id=r.user_id
 where r.visibility='public' and (p_id is null or r.id=p_id)
 and (coalesce(p_query,'')='' or position(lower(left(p_query,100)) in lower(r.document->>'title'))>0)
 and (coalesce(p_category,'')='' or r.document->>'category'=p_category)
 order by case when p_sort='updated' then r.updated_at else r.published_at end desc,r.id
 limit 24 offset greatest(0,least(coalesce(p_offset,0),100000))
$$;
revoke all on function public.browse_public_recipes(uuid,text,text,text,integer) from public;
grant execute on function public.browse_public_recipes(uuid,text,text,text,integer) to anon,authenticated;
create index user_recipes_public_recent on public.user_recipes(published_at desc,id) where visibility='public';
-- No SELECT grant/policy for anon on user_recipes or profiles. Owner writes are unchanged.
