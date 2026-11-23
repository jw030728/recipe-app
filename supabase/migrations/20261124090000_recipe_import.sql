-- PR #28: reviewed private imports and distributed per-account fetch limits.
-- Run manually after existing migrations; never from the app/build.
begin;

-- Do not change existing public data automatically if source metadata already exists.
do $$
begin
  if exists (select 1 from public.user_recipes
             where visibility='public' and document ? 'source') then
    raise check_violation using message='Review public source metadata before migration';
  end if;
end $$;

create function public.valid_recipe_import_source(s jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  return coalesce(
    jsonb_typeof(s)='object' and
    jsonb_typeof(s->'url')='string' and length(s->>'url') between 1 and 2048 and s->>'url' ~ '^https?://' and
    jsonb_typeof(s->'site')='string' and length(s->>'site')<=200 and
    jsonb_typeof(s->'author')='string' and length(s->>'author')<=300 and
    jsonb_typeof(s->'yield')='string' and length(s->>'yield')<=100 and
    jsonb_typeof(s->'prepTime')='string' and length(s->>'prepTime')<=80 and
    jsonb_typeof(s->'cookTime')='string' and length(s->>'cookTime')<=80, false);
exception when others then return false;
end $$;

-- Preserve the existing field/quantity/step limits. Only permit positive original
-- serving counts (e.g. 3) and validate optional provenance in the JSONB document.
create or replace function public.valid_private_recipe_document(d jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare i jsonb; s jsonb; q text; bounds text[];
begin
 if jsonb_typeof(d) is distinct from 'object' or not (d ?& array['title','description','category','base_servings','minutes','difficulty','ingredients','steps']) then return false; end if;
 if jsonb_typeof(d->'title') is distinct from 'string' or length(btrim(d->>'title')) not between 1 and 100 or
 jsonb_typeof(d->'description') is distinct from 'string' or length(d->>'description')>2000 or
 jsonb_typeof(d->'category') is distinct from 'string' or d->>'category' not in ('한식','일식','중식','양식','동남아','간단요리','기타') or
 jsonb_typeof(d->'difficulty') is distinct from 'string' or d->>'difficulty' not in ('초보','보통','숙련') or
 jsonb_typeof(d->'base_servings') is distinct from 'number' or (d->>'base_servings')::numeric<=0 or (d->>'base_servings')::numeric>1000 or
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
 if d ? 'source' and not public.valid_recipe_import_source(d->'source') then return false;end if;
 return true;
exception when others then return false;
end;
$$;
-- The validator already includes the limits formerly repeated by this constraint.
alter table public.user_recipes drop constraint recipe_document;
alter table public.user_recipes add constraint recipe_document
  check (public.valid_private_recipe_document(document));

-- Enforce private-only imports even for direct PostgREST writes by the owner.
create function public.guard_imported_recipe() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.document ? 'source' and new.visibility<>'private' then
    raise check_violation using message='Imported recipes remain private';
  end if;
  if tg_op='UPDATE' and old.document ? 'source' and not (new.document ? 'source') then
    raise check_violation using message='Keep import provenance';
  end if;
  return new;
end $$;
create trigger guard_imported_recipe before insert or update on public.user_recipes
  for each row execute function public.guard_imported_recipe();

-- No raw access: RPCs below operate exclusively on auth.uid(), not a caller's ID.
create table public.recipe_import_limits (
  user_id uuid primary key references auth.users on delete cascade,
  window_start timestamptz not null default now(),
  calls integer not null default 0,
  lease_until timestamptz not null default now(),
  lease uuid
);
alter table public.recipe_import_limits enable row level security;
revoke all on public.recipe_import_limits from public,anon,authenticated;

create function public.begin_recipe_import() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid();
  r public.recipe_import_limits;
  token uuid;
begin
  if u is null then raise insufficient_privilege; end if;
  insert into public.recipe_import_limits(user_id) values(u) on conflict do nothing;
  select * into r from public.recipe_import_limits where user_id=u for update;
  if r.lease_until>now() then
    return jsonb_build_object('allowed',false,'reason','busy');
  end if;
  if r.window_start>now()-interval '1 minute' and r.calls>=6 then
    return jsonb_build_object('allowed',false,'reason','limit');
  end if;
  token:=gen_random_uuid();
  update public.recipe_import_limits
  set calls=case when window_start<=now()-interval '1 minute' then 1 else calls+1 end,
      window_start=case when window_start<=now()-interval '1 minute' then now() else window_start end,
      lease=token, lease_until=now()+interval '15 seconds'
  where user_id=u;
  return jsonb_build_object('allowed',true,'lease',token);
end $$;

create function public.end_recipe_import(p_lease uuid) returns void
language sql security definer set search_path='' as $$
  update public.recipe_import_limits set lease_until=now(),lease=null
  where user_id=auth.uid() and lease=p_lease
$$;
revoke all on function public.begin_recipe_import(),public.end_recipe_import(uuid) from public,anon;
grant execute on function public.begin_recipe_import(),public.end_recipe_import(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
