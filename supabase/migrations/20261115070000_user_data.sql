-- Apply once to the intended Supabase project. This file is NOT applied by Next.js.
begin;

create table public.ingredient_definitions (
  id text primary key,
  canonical_name text not null unique,
  aliases text[] not null default '{}'
);

-- Same stable IDs and aliases as features/ingredients/data/local-ingredients.ts.
insert into public.ingredient_definitions(id, canonical_name, aliases) values
  ('egg', '달걀', ARRAY['계란']::text[]),
  ('pork', '돼지고기', ARRAY['돈육']::text[]),
  ('beef', '소고기', ARRAY['쇠고기', '우육']::text[]),
  ('chicken', '닭고기', ARRAY['계육']::text[]),
  ('green-onion', '대파', ARRAY[]::text[]),
  ('onion', '양파', ARRAY[]::text[]),
  ('kimchi', '김치', ARRAY[]::text[]),
  ('cooked-rice', '밥', ARRAY[]::text[]),
  ('rice', '쌀', ARRAY[]::text[]),
  ('sesame-oil', '참기름', ARRAY[]::text[]),
  ('pasta', '파스타면', ARRAY[]::text[]),
  ('tomato', '토마토', ARRAY[]::text[]),
  ('garlic', '마늘', ARRAY[]::text[]),
  ('basil', '바질', ARRAY[]::text[]),
  ('olive-oil', '올리브유', ARRAY['올리브오일']::text[]),
  ('tofu', '두부', ARRAY[]::text[]),
  ('lettuce', '양상추', ARRAY[]::text[]),
  ('soy-sauce', '간장', ARRAY[]::text[]),
  ('bread', '식빵', ARRAY[]::text[]),
  ('milk', '우유', ARRAY[]::text[]),
  ('butter', '버터', ARRAY[]::text[]),
  ('potato', '감자', ARRAY[]::text[]),
  ('carrot', '당근', ARRAY[]::text[]),
  ('zucchini', '애호박', ARRAY[]::text[]),
  ('gochujang', '고추장', ARRAY[]::text[]),
  ('salt', '소금', ARRAY[]::text[]),
  ('sugar', '설탕', ARRAY[]::text[]),
  ('pepper', '후추', ARRAY[]::text[]),
  ('cooking-oil', '식용유', ARRAY[]::text[]),
  ('cheese', '치즈', ARRAY[]::text[]),
  ('water', '물', ARRAY[]::text[]),
  ('kimchi-juice', '김칫국물', ARRAY['김치국물']::text[]),
  ('sesame-seeds', '참깨', ARRAY['볶은 참깨']::text[]),
  ('gim', '김', ARRAY['구운 김']::text[]),
  ('vinegar', '식초', ARRAY[]::text[]),
  ('ginger', '생강', ARRAY[]::text[]);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pantry_items (
  user_id uuid not null references auth.users(id) on delete cascade,
  ingredient_key text not null default '',
  ingredient_id text references public.ingredient_definitions(id),
  name text not null check (char_length(name) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, ingredient_key)
);

-- Recipe IDs intentionally remain compatible with the local sample catalog.
-- Unknown legacy IDs are retained; a future recipe catalog migration must preserve them.
create table public.saved_recipes (
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id text not null check (char_length(recipe_id) between 1 and 128),
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.browser_imports (
  user_id uuid not null references auth.users(id) on delete cascade,
  import_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, import_id)
);

alter table public.ingredient_definitions enable row level security;
alter table public.profiles enable row level security;
alter table public.pantry_items enable row level security;
alter table public.saved_recipes enable row level security;
alter table public.browser_imports enable row level security;

revoke all on public.ingredient_definitions, public.profiles, public.pantry_items,
  public.saved_recipes, public.browser_imports from public, anon, authenticated;
grant select on public.ingredient_definitions to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.pantry_items,
  public.saved_recipes to authenticated;
grant select, insert on public.browser_imports to authenticated;

create policy ingredient_catalog_read on public.ingredient_definitions
  for select to anon, authenticated using (true);
create policy own_profile on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_pantry on public.pantry_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_saved on public.saved_recipes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_import_read on public.browser_imports for select to authenticated
  using ((select auth.uid()) = user_id);
create policy own_import_insert on public.browser_imports for insert to authenticated
  with check ((select auth.uid()) = user_id);

create function public.ingredient_lookup_key(value text) returns text
language sql immutable strict set search_path = ''
as $$ select lower(regexp_replace(normalize(value, NFC), '\s+', '', 'g')); $$;
revoke all on function public.ingredient_lookup_key(text) from public;
grant execute on function public.ingredient_lookup_key(text) to authenticated;

create function public.normalize_pantry_item() returns trigger
language plpgsql set search_path = '' as $$
declare item public.ingredient_definitions%rowtype;
begin
  new.name := btrim(normalize(new.name, NFC));
  select d.* into item from public.ingredient_definitions d
  where public.ingredient_lookup_key(d.canonical_name) = public.ingredient_lookup_key(new.name)
    or exists (select 1 from unnest(d.aliases) a
      where public.ingredient_lookup_key(a) = public.ingredient_lookup_key(new.name))
  limit 1;
  new.ingredient_id := item.id;
  new.name := coalesce(item.canonical_name, new.name);
  new.ingredient_key := case when item.id is not null then 'id:' || item.id
    else 'name:' || public.ingredient_lookup_key(new.name) end;
  if new.ingredient_key = 'name:' then
    raise check_violation using message = 'Ingredient name must not be blank';
  end if;
  -- Serialize imports and direct writes for the same owner, including concurrent inserts.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if not exists (select 1 from public.pantry_items
      where user_id = new.user_id and ingredient_key = new.ingredient_key)
      and (select count(*) from public.pantry_items where user_id = new.user_id)
        - (case when tg_op = 'UPDATE' and old.user_id = new.user_id then 1 else 0 end) >= 50 then
    raise check_violation using message = 'Pantry capacity exceeded';
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.normalize_pantry_item() from public;
create trigger normalize_pantry before insert or update on public.pantry_items
  for each row execute function public.normalize_pantry_item();

create function public.touch_profile() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
revoke all on function public.touch_profile() from public;
create trigger touch_profile before update on public.profiles
  for each row execute function public.touch_profile();

-- Metadata supplied by the registering user is not trusted as an authorization source.
create function public.create_user_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id) values (new.id) on conflict do nothing;
  return new;
end; $$;
revoke all on function public.create_user_profile() from public, anon, authenticated;
create trigger create_user_profile after insert on auth.users
  for each row execute function public.create_user_profile();
insert into public.profiles(user_id) select id from auth.users on conflict do nothing;

-- SECURITY INVOKER: import runs with the caller's RLS permissions, never service_role.
-- The ledger and every insert are one transaction; errors roll back the entire import.
create function public.import_browser_data(
  p_import_id uuid, p_pantry text[], p_saved_recipe_ids text[]
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise insufficient_privilege using message = 'Authentication required'; end if;
  if p_import_id is null or p_pantry is null or p_saved_recipe_ids is null
      or cardinality(p_pantry) > 50 or cardinality(p_saved_recipe_ids) > 1000
      or exists (select 1 from unnest(p_pantry) n where n is null or char_length(btrim(n)) not between 1 and 20)
      or exists (select 1 from unnest(p_saved_recipe_ids) n where n is null or char_length(n) not between 1 and 128) then
    raise check_violation using message = 'Invalid browser data';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  insert into public.browser_imports(user_id, import_id) values (owner_id, p_import_id)
    on conflict do nothing;
  if not found then return jsonb_build_object('already_imported', true); end if;

  insert into public.pantry_items(user_id, name)
    select owner_id, n from unnest(p_pantry) n on conflict do nothing;
  insert into public.saved_recipes(user_id, recipe_id)
    select owner_id, n from unnest(p_saved_recipe_ids) n on conflict do nothing;
  return jsonb_build_object('already_imported', false);
end; $$;
revoke all on function public.import_browser_data(uuid, text[], text[]) from public, anon;
grant execute on function public.import_browser_data(uuid, text[], text[]) to authenticated;

notify pgrst, 'reload schema';
commit;
