create function public.valid_private_recipe_document(d jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare i jsonb; s jsonb; q text; bounds text[];
begin
 if jsonb_typeof(d) is distinct from 'object' or not (d ?& array['title','description','category','base_servings','minutes','difficulty','ingredients','steps']) then return false; end if;
 if jsonb_typeof(d->'title') is distinct from 'string' or length(btrim(d->>'title')) not between 1 and 100 or
 jsonb_typeof(d->'description') is distinct from 'string' or length(d->>'description')>2000 or
 jsonb_typeof(d->'category') is distinct from 'string' or d->>'category' not in ('한식','일식','중식','양식','동남아','간단요리','기타') or
 jsonb_typeof(d->'difficulty') is distinct from 'string' or d->>'difficulty' not in ('초보','보통','숙련') or
 jsonb_typeof(d->'base_servings') is distinct from 'number' or d->>'base_servings' not in ('1','2','4') or
 jsonb_typeof(d->'minutes') is distinct from 'string' or
 jsonb_typeof(d->'ingredients') is distinct from 'array' or jsonb_typeof(d->'steps') is distinct from 'array' then return false; end if;
 if d->>'minutes'<>'' and ((d->>'minutes') !~ '^\d+$' or (d->>'minutes')::numeric not between 1 and 1440) then return false; end if;
 if jsonb_array_length(d->'ingredients') not between 1 and 50 or jsonb_array_length(d->'steps') not between 1 and 30 or octet_length(d::text)>200000 then return false; end if;
 for i in select value from jsonb_array_elements(d->'ingredients') loop
 if jsonb_typeof(i) is distinct from 'object' or not(i ?& array['name','quantity','unit','cupMl','preparation','optional']) or
 jsonb_typeof(i->'name') is distinct from 'string' or length(btrim(i->>'name')) not between 1 and 80 or
 jsonb_typeof(i->'quantity') is distinct from 'string' or length(i->>'quantity')>50 or
 jsonb_typeof(i->'unit') is distinct from 'string' or i->>'unit' not in ('','g','mL','개','쪽','장','대','큰술','작은술','컵') or
 jsonb_typeof(i->'cupMl') is distinct from 'string' or length(i->>'cupMl')>10 or
 jsonb_typeof(i->'preparation') is distinct from 'string' or length(i->>'preparation')>500 or
 jsonb_typeof(i->'optional') is distinct from 'boolean' then return false; end if;
 if i->>'unit'='컵' and i->>'cupMl' not in ('','200','236.5882','240') then return false; end if;
 q:=i->>'quantity';
 if q in ('약간','적당량','취향껏') then continue; end if;
 if q ~ '^\d*\.?\d+$' then if q::numeric<=0 or q::numeric>1000000 then return false; end if;
 else
 bounds:=regexp_match(q,'^(\d*\.?\d+)\s*[~–]\s*(\d*\.?\d+)$');
 if bounds is null or bounds[1]::numeric<=0 or bounds[2]::numeric<bounds[1]::numeric or bounds[2]::numeric>1000000 then return false; end if;
 end if;
 end loop;
 for s in select value from jsonb_array_elements(d->'steps') loop
 if jsonb_typeof(s) is distinct from 'object' or not(s ?& array['description','minutes','heat','doneness','caution']) or
 jsonb_typeof(s->'description') is distinct from 'string' or length(btrim(s->>'description')) not between 1 and 4000 or
 jsonb_typeof(s->'minutes') is distinct from 'string' or
 s->>'heat' not in ('unspecified','off','medium-low','medium','medium-high','simmer','boil','toaster') or jsonb_typeof(s->'heat') is distinct from 'string' or
 jsonb_typeof(s->'doneness') is distinct from 'string' or length(s->>'doneness')>500 or
 jsonb_typeof(s->'caution') is distinct from 'string' or length(s->>'caution')>500 then return false; end if;
 if s->>'minutes'<>'' and ((s->>'minutes')!~'^\d+$' or (s->>'minutes')::numeric not between 1 and 1440) then return false; end if;
 end loop;
 return true;
exception when others then return false;
end;
$$;
-- Apply manually after existing migrations. No public sharing policy is enabled.
create table public.user_recipes (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 document jsonb not null,
 visibility text not null default 'private' check (visibility = 'private'),
 revision integer not null default 1 check (revision > 0),
 photo_path text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint recipe_document check (public.valid_private_recipe_document(document) and 
   jsonb_typeof(document) = 'object' and
   jsonb_typeof(document->'title') = 'string' and length(btrim(document->>'title')) between 1 and 100 and
   (document->>'base_servings') in ('1','2','4') and
   jsonb_typeof(document->'ingredients') = 'array' and jsonb_array_length(document->'ingredients') between 1 and 50 and
   jsonb_typeof(document->'steps') = 'array' and jsonb_array_length(document->'steps') between 1 and 30 and
   octet_length(document::text) <= 200000 and
   document ?& array['title','base_servings','ingredients','steps']
 ),
 constraint owned_photo check (photo_path is null or photo_path like user_id::text || '/' || id::text || '/%')
);
create index user_recipes_recent on public.user_recipes(user_id, updated_at desc);
alter table public.user_recipes enable row level security;
grant select, insert, update, delete on public.user_recipes to authenticated;
revoke all on public.user_recipes from anon;
create policy recipe_owner on public.user_recipes for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create function public.guard_private_recipe() returns trigger language plpgsql set search_path = '' as $$
begin
 if tg_op = 'UPDATE' then
  if new.id <> old.id or new.user_id <> old.user_id then raise exception 'Immutable recipe owner'; end if;
  new.created_at := old.created_at;
  new.revision := old.revision + 1;
 else new.revision := 1;
 end if;
 new.updated_at := now();
 return new;
end;
$$;
create trigger private_recipe_revision before insert or update on public.user_recipes
 for each row execute function public.guard_private_recipe();

-- Private images. Storage API removes objects; never delete storage.objects directly.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
 values ('recipe-photos', 'recipe-photos', false, 3145728, array['image/jpeg','image/png','image/webp']);
create policy recipe_photo_read on storage.objects for select to authenticated
 using (bucket_id='recipe-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy recipe_photo_upload on storage.objects for insert to authenticated
 with check (bucket_id='recipe-photos' and (storage.foldername(name))[1]=(select auth.uid())::text
 and exists(select 1 from public.user_recipes r where r.id::text=(storage.foldername(name))[2] and r.user_id=(select auth.uid())));
create policy recipe_photo_delete on storage.objects for delete to authenticated
 using (bucket_id='recipe-photos' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- No UPDATE policy: new immutable path for each replacement.
