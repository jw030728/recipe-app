-- User preferences RLS, consent, constraints and deletion in genuine PostgreSQL.
begin;
create function pg_temp.pref_assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL: %',label; end if;
raise notice 'PASS: %',label; end; $$;
create function pg_temp.pref_denied(statement text,label text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when insufficient_privilege then raise notice 'PASS: %',label; return; end;
  raise exception 'FAIL: permission unexpectedly granted: %',label;
end; $$;
create function pg_temp.pref_invalid(statement text,label text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when check_violation or not_null_violation then raise notice 'PASS: %',label; return; end;
  raise exception 'FAIL: invalid data unexpectedly accepted: %',label;
end; $$;

insert into auth.users values ('44444444-4444-4444-8444-444444444444'),('55555555-5555-4555-8555-555555555555');
select pg_temp.pref_assert((select relrowsecurity from pg_class where oid='public.user_preferences'::regclass),'preferences RLS enabled');
select pg_temp.pref_assert(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='user_preferences' and column_name in ('household_size','default_servings','servings')),'no household or account servings fields');
set local role anon;
select pg_temp.pref_denied('select * from public.user_preferences','anonymous preferences read denied');
select pg_temp.pref_denied($q$insert into public.user_preferences(user_id) values ('44444444-4444-4444-8444-444444444444')$q$,'anonymous preferences write denied');

set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select pg_temp.pref_assert((select count(*)=0 from public.user_preferences),'missing JWT sees no preferences');
select pg_temp.pref_denied($q$insert into public.user_preferences(user_id) values ('44444444-4444-4444-8444-444444444444')$q$,'missing JWT cannot insert preferences');
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
select pg_temp.pref_assert((select count(*)=0 from public.user_preferences),'existing user without preferences is supported');
insert into public.user_preferences(user_id,cuisines,skill,foods,avoided_ingredients,onboarding_status)
values(auth.uid(),array['korean','japanese','korean'],'beginner',array['noodles'],array['계란','달걀','돈육','내재료'],'completed');
select pg_temp.pref_assert((select cuisines=array['korean','japanese'] and foods=array['noodles'] and skill='beginner' from public.user_preferences),'owner choices stored and duplicates removed');
select pg_temp.pref_assert((select avoided_ingredients=array['달걀','돼지고기','내재료'] from public.user_preferences),'avoided ingredients canonicalized without dropping custom names');
select pg_temp.pref_assert((select completed_at is not null and skipped_at is null from public.user_preferences),'completion timestamp managed by database');
select pg_temp.pref_denied($q$insert into public.user_preferences(user_id) values ('55555555-5555-4555-8555-555555555555')$q$,'cannot create another account preferences');
select pg_temp.pref_denied($q$update public.user_preferences set user_id='55555555-5555-4555-8555-555555555555'$q$,'cannot reassign preferences ownership');
select pg_temp.pref_invalid($q$update public.user_preferences set cuisines=array['unrecognized']$q$,'unknown cuisine rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set foods=array['unrecognized']$q$,'unknown preferred food rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set skill='expert-ish'$q$,'unknown skill rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set schema_version=999$q$,'unsupported settings version rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set onboarding_status='unknown'$q$,'unsupported onboarding status rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set cuisines=array[null]::text[]$q$,'null choice rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set avoided_ingredients=array['  ']$q$,'blank avoided ingredient rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set avoided_ingredients=array[repeat('a',21)]$q$,'overlong ingredient rejected');
select pg_temp.pref_invalid($q$update public.user_preferences set allergies=array['계란'],allergy_consent=false$q$,'allergies require explicit consent');
select pg_temp.pref_invalid($q$update public.user_preferences set allergies=array['계란'],allergy_consent=true,allergy_notice_version=999$q$,'allergy notice version enforced');
update public.user_preferences set allergies=array['계란','달걀','우유'],allergy_consent=true,allergy_notice_version=1,allergy_consent_at='2000-01-01';
select pg_temp.pref_assert((select allergies=array['달걀','우유'] and allergy_consent and allergy_consent_at=now() and allergy_notice_version=1 from public.user_preferences),'allergy aliases deduplicated and server consent timestamp recorded');
update public.user_preferences set allergies='{}',allergy_consent=false;
select pg_temp.pref_assert((select allergies='{}' and not allergy_consent and allergy_consent_at is null and allergy_notice_version is null from public.user_preferences),'allergy deletion removes data and consent metadata');
update public.user_preferences set onboarding_status='skipped';
select pg_temp.pref_assert((select onboarding_status='skipped' and skipped_at is not null and completed_at is null from public.user_preferences),'skip recorded without requiring a completed questionnaire');
update public.user_preferences set onboarding_status='incomplete';
select pg_temp.pref_assert((select completed_at is null and skipped_at is null from public.user_preferences),'incomplete clears terminal timestamps');

select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
select pg_temp.pref_assert((select count(*)=0 from public.user_preferences),'account B cannot read A preferences');
update public.user_preferences set skill='advanced'; delete from public.user_preferences;
insert into public.user_preferences(user_id,skill,onboarding_status) values(auth.uid(),'intermediate','skipped');
select pg_temp.pref_assert((select skill='intermediate' from public.user_preferences),'account B maintains independent preferences');
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
select pg_temp.pref_assert((select skill='beginner' from public.user_preferences),'account B cannot update or delete A preferences');
delete from public.user_preferences where user_id=auth.uid();
select pg_temp.pref_assert((select count(*)=0 from public.user_preferences),'owner can delete all settings and onboarding metadata');
insert into public.user_preferences(user_id) values(auth.uid());
select pg_temp.pref_assert((select onboarding_status='incomplete' and schema_version=1 from public.user_preferences),'deleted settings can restart with safe defaults');
reset role;
delete from auth.users where id='44444444-4444-4444-8444-444444444444';
select pg_temp.pref_assert(not exists(select 1 from public.user_preferences where user_id='44444444-4444-4444-8444-444444444444'),'Auth deletion cascades preferences');
rollback;
