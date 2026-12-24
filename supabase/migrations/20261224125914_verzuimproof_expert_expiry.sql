-- The overview only needs a count. Keep the time window, PDF checks and
-- owner permissions identical to the paginated expert list.
create or replace function cms.manage_experts(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  term text:=lower(btrim(coalesce(payload->>'query','')));
  skip_rows int:=coalesce((payload->>'offset')::int,0);
  soon_only boolean:=command='expert_expiry' or coalesce(payload->'expiring'='true'::jsonb,false);
  -- Include the entire Dutch calendar date two months from today.
  cutoff timestamptz:=((now() at time zone 'Europe/Amsterdam')::date
    + interval '2 months' + interval '1 day') at time zone 'Europe/Amsterdam';
  result jsonb;
begin
  if cms.check_admin_session() is not true then raise exception 'cms.access_denied' using errcode='42501'; end if;
  if command='expert_remove' then
    delete from cms.experts where id=(payload->>'id')::uuid;
    return jsonb_build_object('removed',found);
  end if;
  if command not in ('experts','expert_expiry') or length(term)>254 or skip_rows<0
    then raise exception 'cms.invalid_selection'; end if;
  with active as materialized (
    select e.*, e.expires_at<cutoff as expiring
    from cms.experts e
    where e.expires_at>now() and (not soon_only or e.expires_at<cutoff)
      and exists (
        select from storage.objects o where o.bucket_id='vp-expert-cvs' and o.name=e.id::text||'.pdf'
          and o.metadata->>'mimetype'='application/pdf' and (o.metadata->>'size')::bigint between 1 and 3145728
      )
  ), matches as materialized (
    select * from active
    where term='' or strpos(lower(first_name||' '||last_name||' '||email||' '||phone),term)>0
  ), page as (
    select * from matches order by case when soon_only then expires_at end,consented_at desc,id
    limit 30 offset skip_rows
  )
  select jsonb_build_object('expiring',(select count(*) from active where expiring))
    || case when command='expert_expiry' then '{}'::jsonb else jsonb_build_object(
      'total',(select count(*) from matches),
      'rows',coalesce((select jsonb_agg(p order by case when soon_only then p.expires_at end,p.consented_at desc,p.id)
                       from page p),'[]'::jsonb)
    ) end into result;
  return result;
end $$;

create or replace function public.vp_cms(command text,payload jsonb) returns jsonb
language sql security invoker set search_path=''
begin atomic
  select case when command in ('experts','expert_remove','expert_expiry') then cms.manage_experts(command,payload)
    when command in ('newsletter','newsletter_remove') then cms.manage_newsletter(command,payload)
    else cms.manage_website(command,payload) end;
end;
revoke all on function cms.manage_experts(text,jsonb),public.vp_cms(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function cms.manage_experts(text,jsonb),public.vp_cms(text,jsonb) to authenticated;
