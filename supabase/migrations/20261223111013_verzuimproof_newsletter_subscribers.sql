-- Subscriber data stays outside content versions, previews and public reads.
create table cms.newsletter_subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (
    email=lower(btrim(email)) and char_length(email)<=254 and
    char_length(split_part(email,'@',1))<=64 and
    email ~ '^[a-z0-9_][a-z0-9_.+%''-]*@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
    and email !~ '\.\.|\.@'
  ),
  first_name text not null check (
    char_length(first_name) between 1 and 80 and first_name=btrim(first_name)
    and first_name !~ '[[:cntrl:]<>]|^[[:space:]=+@-]' and first_name ~ '[[:alpha:]]'
  ),
  language text not null check (language in ('nl','en')),
  subscribed_at timestamptz not null default now(),
  consent_version text not null default 'website-newsletter-v1'
);
alter table cms.newsletter_subscribers enable row level security;
revoke all on cms.newsletter_subscribers from public,anon,authenticated,service_role;
revoke all on sequence cms.newsletter_subscribers_id_seq from public,anon,authenticated,service_role;

-- Anonymous writes are deliberately narrow. No subscriber data is returned.
create function cms.subscribe_newsletter(address text,given_name text,locale text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into cms.newsletter_subscribers(email,first_name,language)
    values (lower(btrim(address)),btrim(given_name),locale)
    on conflict (email) do nothing;
  return found;
exception when check_violation or not_null_violation then
  raise exception 'newsletter.invalid' using errcode='22023';
end $$;

create function public.vp_newsletter_signup(address text,given_name text,locale text) returns boolean
language sql security invoker set search_path = ''
begin atomic select cms.subscribe_newsletter(address,given_name,locale); end;

-- Reuse the same owner check as maintenance, including the active Auth session.
create function cms.manage_newsletter(command text,payload jsonb) returns jsonb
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
      select id,first_name,email,language,subscribed_at
      from cms.newsletter_subscribers
      where (cursor_id is null or id<cursor_id)
        and (locale='' or language=locale)
        and (term='' or strpos(email,term)>0 or strpos(lower(first_name),term)>0)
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
        and (term='' or strpos(email,term)>0 or strpos(lower(first_name),term)>0)
    ));
  end if;
  return result;
end $$;

create or replace function public.vp_cms(command text,payload jsonb) returns jsonb
language sql security invoker set search_path = ''
begin atomic
  select case when command in ('newsletter','newsletter_remove')
    then cms.manage_newsletter(command,payload)
    else cms.manage_website(command,payload) end;
end;

revoke all on function cms.subscribe_newsletter(text,text,text),public.vp_newsletter_signup(text,text,text),
  cms.manage_newsletter(text,jsonb),public.vp_cms(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function cms.subscribe_newsletter(text,text,text),public.vp_newsletter_signup(text,text,text) to anon;
grant execute on function cms.manage_newsletter(text,jsonb),public.vp_cms(text,jsonb) to authenticated;
notify pgrst,'reload schema';
