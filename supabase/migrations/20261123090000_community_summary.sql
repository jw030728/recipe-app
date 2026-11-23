-- Additive, bounded summary only; no table or existing policy changes.
create function public.community_summaries(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if p_ids is null or cardinality(p_ids)>24 then raise invalid_parameter_value; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'id',r.id,'likes',(select count(*) from public.recipe_likes l where l.recipe_id=r.id),
 'liked',exists(select 1 from public.recipe_likes l where l.recipe_id=r.id and l.user_id=auth.uid()),
 'saved',exists(select 1 from public.community_saves s where s.recipe_id=r.id and s.user_id=auth.uid()),
 'ownRecipe',coalesce(r.user_id=auth.uid(),false)))
 from public.user_recipes r where r.id=any(p_ids) and r.visibility='public'),'[]'::jsonb);
end $$;
revoke all on function public.community_summaries(uuid[]) from public;
grant execute on function public.community_summaries(uuid[]) to anon,authenticated;
notify pgrst, 'reload schema';
