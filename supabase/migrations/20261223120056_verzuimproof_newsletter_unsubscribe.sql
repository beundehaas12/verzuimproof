-- An exact address can opt out immediately. Only the owner can read or
-- permanently clear pending requests after processing any earlier exports.
alter table cms.newsletter_subscribers add column unsubscribed_at timestamptz;
alter table cms.newsletter_subscribers alter column consent_version set default 'website-newsletter-v3';

create function cms.unsubscribe_newsletter(address text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if address is null or char_length(btrim(address)) not between 3 and 254
     or position('@' in address)<2 then
    raise exception 'newsletter.invalid' using errcode='22023';
  end if;
  update cms.newsletter_subscribers
     set unsubscribed_at=now()
   where email=lower(btrim(address)) and unsubscribed_at is null;
  -- Same result for a new request, an unknown email and a repeat request.
  return true;
end $$;

create function public.vp_newsletter_unsubscribe(address text) returns boolean
language sql security invoker set search_path = ''
begin atomic select cms.unsubscribe_newsletter(address); end;
revoke all on function cms.unsubscribe_newsletter(text),public.vp_newsletter_unsubscribe(text)
  from public,anon,authenticated,service_role;
grant execute on function cms.unsubscribe_newsletter(text),public.vp_newsletter_unsubscribe(text) to anon;

-- A new signup supersedes a pending opt-out. Use the new ID so an older
-- admin view cannot delete the new subscription when clearing the request.
create or replace function cms.subscribe_newsletter(address text,locale text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into cms.newsletter_subscribers as s(email,language)
    values (lower(btrim(address)),locale)
    on conflict (email) do update
      set id=default, language=excluded.language, subscribed_at=excluded.subscribed_at,
          consent_version=excluded.consent_version, unsubscribed_at=null
      where s.unsubscribed_at is not null;
  return found;
exception when check_violation or not_null_violation then
  raise exception 'newsletter.invalid' using errcode='22023';
end $$;

create or replace function cms.manage_newsletter(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  term text := lower(btrim(coalesce(payload->>'query','')));
  locale text := coalesce(payload->>'language','');
  exporting boolean := coalesce(payload->>'export'='true',false);
  pending boolean := coalesce(payload->>'pending'='true',false);
  page_size integer := case when exporting then 500 else 30 end;
  cursor_id bigint;
  result jsonb;
begin
  if cms.check_admin_session() is not true then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  if command='newsletter_remove' then
    delete from cms.newsletter_subscribers
      where id=(payload->>'id')::bigint and (unsubscribed_at is not null)=pending;
    return jsonb_build_object('removed',found);
  end if;
  if command is distinct from 'newsletter' or length(term)>254 or locale not in ('','nl','en')
     or (exporting and pending) then
    raise exception 'cms.invalid_selection';
  end if;
  cursor_id := (payload->>'before')::bigint;
  select jsonb_build_object('rows',coalesce(jsonb_agg(r order by r.id desc),'[]'::jsonb))
    into result from (
      select id,email,language,subscribed_at,unsubscribed_at
      from cms.newsletter_subscribers
      where (unsubscribed_at is not null)=pending
        and (cursor_id is null or id<cursor_id)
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
    select result||jsonb_build_object(
      'total',count(*) filter (where (unsubscribed_at is not null)=pending
        and (locale='' or language=locale) and (term='' or strpos(email,term)>0)),
      'pending',count(*) filter (where unsubscribed_at is not null))
    into result from cms.newsletter_subscribers;
  end if;
  return result;
end $$;

notify pgrst,'reload schema';
