-- Keep existing subscriptions. Only remove the unused column if no one has provided a name.
do $$
begin
  lock table cms.newsletter_subscribers in access exclusive mode;
  if exists(select from cms.newsletter_subscribers where first_name is not null) then
    alter table cms.newsletter_subscribers alter column first_name drop not null;
  else
    alter table cms.newsletter_subscribers drop column first_name;
  end if;
end $$;
alter table cms.newsletter_subscribers alter column consent_version set default 'website-newsletter-v2';

create function cms.subscribe_newsletter(address text,locale text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into cms.newsletter_subscribers(email,language)
    values (lower(btrim(address)),locale)
    on conflict (email) do nothing;
  return found;
exception when check_violation or not_null_violation then
  raise exception 'newsletter.invalid' using errcode='22023';
end $$;

create function public.vp_newsletter_signup(address text,locale text) returns boolean
language sql security invoker set search_path = ''
begin atomic select cms.subscribe_newsletter(address,locale); end;

-- During rollout the previous web build may still call the original signature.
-- Ignore the extra parameter entirely, even for those requests.
create or replace function public.vp_newsletter_signup(address text,given_name text,locale text) returns boolean
language sql security invoker set search_path = ''
begin atomic select cms.subscribe_newsletter(address,locale); end;
drop function cms.subscribe_newsletter(text,text,text);
revoke all on function cms.subscribe_newsletter(text,text),public.vp_newsletter_signup(text,text)
  from public,anon,authenticated,service_role;
grant execute on function cms.subscribe_newsletter(text,text),public.vp_newsletter_signup(text,text) to anon;

create or replace function cms.manage_newsletter(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  term text := lower(btrim(coalesce(payload->>'query','')));
  locale text := coalesce(payload->>'language','');
  page_size integer := case when payload->>'export'='true' then 500 else 30 end;
  cursor_id bigint;
  result jsonb;
begin
  if cms.check_admin_session() is not true then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  if command='newsletter_remove' then
    delete from cms.newsletter_subscribers where id=(payload->>'id')::bigint;
    return jsonb_build_object('removed',found);
  end if;
  if command is distinct from 'newsletter' or length(term)>254 or locale not in ('','nl','en') then
    raise exception 'cms.invalid_selection';
  end if;
  cursor_id := (payload->>'before')::bigint;
  select jsonb_build_object('rows',coalesce(jsonb_agg(r order by r.id desc),'[]'::jsonb))
    into result from (
      select id,email,language,subscribed_at
      from cms.newsletter_subscribers
      where (cursor_id is null or id<cursor_id)
        and (locale='' or language=locale)
        and (term='' or strpos(email,term)>0)
      order by id desc limit page_size+1
    ) r;
  if jsonb_array_length(result->'rows')>page_size then
    result:=jsonb_build_object('rows',(result->'rows')-page_size,'more',true);
  else
    result:=result||jsonb_build_object('more',false);
  end if;
  if cursor_id is null then
    result:=result||jsonb_build_object('total',(
      select count(*) from cms.newsletter_subscribers
      where (locale='' or language=locale)
        and (term='' or strpos(email,term)>0)
    ));
  end if;
  return result;
end $$;

notify pgrst,'reload schema';
