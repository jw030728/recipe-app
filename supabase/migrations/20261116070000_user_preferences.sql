-- Additive follow-up to 20261115070000_user_data.sql; never applied by the app.
begin;

create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 1 check (schema_version = 1),
  cuisines text[] not null default '{}'
    check (cardinality(cuisines) <= 6 and coalesce(array_ndims(cuisines),1)=1
      and array_position(cuisines,null) is null
      and cuisines <@ array['korean','japanese','chinese','western','southeast-asian','other']::text[]),
  skill text check (skill in ('beginner','intermediate','advanced')),
  foods text[] not null default '{}'
    check (cardinality(foods) <= 8 and coalesce(array_ndims(foods),1)=1
      and array_position(foods,null) is null
      and foods <@ array['rice','noodles','soup','salad','meat','seafood','vegetarian','snack']::text[]),
  avoided_ingredients text[] not null default '{}' check (cardinality(avoided_ingredients) <= 50),
  allergies text[] not null default '{}' check (cardinality(allergies) <= 30),
  allergy_consent boolean not null default false,
  allergy_consent_at timestamptz,
  allergy_notice_version integer,
  onboarding_status text not null default 'incomplete' check (onboarding_status in ('incomplete','completed','skipped')),
  completed_at timestamptz,
  skipped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((cardinality(allergies)=0 and not allergy_consent and allergy_consent_at is null and allergy_notice_version is null)
    or (cardinality(allergies)>0 and allergy_consent and allergy_consent_at is not null and allergy_notice_version=1)),
  check ((onboarding_status='completed' and completed_at is not null and skipped_at is null)
    or (onboarding_status='skipped' and skipped_at is not null and completed_at is null)
    or (onboarding_status='incomplete' and completed_at is null and skipped_at is null))
);

alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
create policy own_preferences on public.user_preferences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Canonicalize the same food aliases used by the pantry without changing the catalog.
create function public.canonical_preference_names(input_names text[]) returns text[]
language plpgsql stable strict set search_path = '' as $$
declare original text; canonical text; lookup text; seen text[] := '{}'; result text[] := '{}';
begin
  if coalesce(array_ndims(input_names),1) <> 1 then
    raise check_violation using message='Preference ingredients must be a one-dimensional list';
  end if;
  foreach original in array input_names loop
    if original is null or char_length(btrim(normalize(original,NFC))) not between 1 and 20 then
      raise check_violation using message='Invalid preference ingredient';
    end if;
    original := btrim(normalize(original,NFC));
    select d.canonical_name into canonical from public.ingredient_definitions d
    where public.ingredient_lookup_key(d.canonical_name)=public.ingredient_lookup_key(original)
      or exists(select 1 from unnest(d.aliases) a where public.ingredient_lookup_key(a)=public.ingredient_lookup_key(original))
    limit 1;
    canonical := coalesce(canonical,original);
    lookup := public.ingredient_lookup_key(canonical);
    if lookup='' then raise check_violation using message='Blank preference ingredient'; end if;
    if not (lookup=any(seen)) then
      result := array_append(result,canonical); seen := array_append(seen,lookup);
    end if;
  end loop;
  return result;
end; $$;
revoke all on function public.canonical_preference_names(text[]) from public,anon;
grant execute on function public.canonical_preference_names(text[]) to authenticated;

create function public.normalize_user_preferences() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Reject nulls and excessive raw input before deduplication.
  if new.cuisines is null or new.foods is null or new.avoided_ingredients is null or new.allergies is null
    or coalesce(array_ndims(new.cuisines),1)<>1 or coalesce(array_ndims(new.foods),1)<>1
    or cardinality(new.cuisines)>6 or cardinality(new.foods)>8
    or cardinality(new.avoided_ingredients)>50 or cardinality(new.allergies)>30 then
    raise check_violation using message='Invalid preference lists';
  end if;
  new.cuisines := array(select value from unnest(new.cuisines) with ordinality n(value, position) group by value order by min(position));
  new.foods := array(select value from unnest(new.foods) with ordinality n(value, position) group by value order by min(position));
  new.avoided_ingredients := public.canonical_preference_names(new.avoided_ingredients);
  new.allergies := public.canonical_preference_names(new.allergies);
  if cardinality(new.allergies)>0 then
    if new.allergy_consent is distinct from true or new.allergy_notice_version is distinct from 1 then
      raise check_violation using message='Explicit allergy consent and notice version required';
    end if;
    if tg_op='UPDATE' and old.allergy_consent and old.allergies=new.allergies and old.allergy_notice_version=1 then
      new.allergy_consent_at := old.allergy_consent_at;
    else new.allergy_consent_at := now(); end if;
  else
    new.allergy_consent := false; new.allergy_consent_at := null; new.allergy_notice_version := null;
  end if;
  new.completed_at := null; new.skipped_at := null;
  if new.onboarding_status='completed' then
    if tg_op='UPDATE' and old.onboarding_status='completed' then new.completed_at := old.completed_at;
    else new.completed_at := now(); end if;
  elsif new.onboarding_status='skipped' then
    if tg_op='UPDATE' and old.onboarding_status='skipped' then new.skipped_at := old.skipped_at;
    else new.skipped_at := now(); end if;
  end if;
  if tg_op='UPDATE' then new.created_at := old.created_at; else new.created_at := now(); end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.normalize_user_preferences() from public,anon,authenticated;
create trigger normalize_user_preferences before insert or update on public.user_preferences
  for each row execute function public.normalize_user_preferences();

notify pgrst,'reload schema';
commit;
