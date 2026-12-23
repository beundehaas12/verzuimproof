-- Keep delivery settings out of versioned content, menus, snapshots for visitors
-- and all public website endpoints. The route credential grants read access only
-- to the destination and an existing form subject, never to the rest of the CMS.
create table cms.contact_delivery (
  singleton boolean primary key default true check (singleton),
  recipient text check (length(recipient) between 5 and 254 and
    recipient ~ '^[a-zA-Z0-9_][a-zA-Z0-9_.+%''-]*@[a-zA-Z0-9.-]+[.][a-zA-Z0-9-]+$'),
  revision bigint not null default 1,
  route_key uuid not null default gen_random_uuid()
);
alter table cms.contact_delivery enable row level security;
revoke all on cms.contact_delivery from public,anon,authenticated,service_role;
insert into cms.contact_delivery default values;

drop function public.vp_contact_route(text);
drop function cms.contact_route(text);

create function cms.contact_route(topic_key text, route_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('recipient',d.recipient,'subject',t.copy->>'title')
  from cms.contact_delivery d
  join cms.items topic on topic.stable_key='topic.'||topic_key and topic.kind='topic'
  join cms.translations t on t.revision_id=topic.live_id and t.locale='nl'
  cross join cms.site_availability availability
  where d.singleton and d.recipient is not null and d.route_key::text=route_token
    and topic.archived_at is null and length(topic_key) between 1 and 120
    and (not availability.enabled or (auth.uid() is not null and cms.check_admin_session() is true))
$$;
create function public.vp_contact_route(topic_key text,route_token text) returns jsonb
language sql stable security invoker set search_path = ''
begin atomic select cms.contact_route(topic_key,route_token); end;
revoke all on function cms.contact_route(text,text),public.vp_contact_route(text,text)
  from public,anon,authenticated,service_role;
grant execute on function cms.contact_route(text,text),public.vp_contact_route(text,text) to anon,authenticated;

-- The existing Contact save button commits both changes atomically. Updating
-- only the delivery address does not create a public release or a revision.
create or replace function cms.manage_website(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; setting cms.site_availability; delivery cms.contact_delivery;
begin
  if command in ('contact_key','maintenance') and cms.check_admin_session() is not true then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  if command='contact_key' then
    return (select jsonb_build_object('key',route_key) from cms.contact_delivery where singleton);
  elsif command='maintenance' then
    if jsonb_typeof(payload->'enabled') is distinct from 'boolean'
       or jsonb_typeof(payload->'revision') is distinct from 'number' then
      raise exception 'cms.invalid_selection';
    end if;
    update cms.site_availability set enabled=(payload->>'enabled')::boolean,revision=revision+1
      where singleton and revision=(payload->>'revision')::bigint returning * into setting;
    result:=jsonb_build_object('conflict',not found);
  else
    -- workspace_action checks the active owner before returning any result.
    result:=cms.workspace_action(command,payload);
    if command in ('catalogue','details') then return result; end if;
    if command='commit' and payload ? 'delivery' then
      if jsonb_typeof(payload#>'{delivery,recipient}') is distinct from 'string'
         or payload->>'due' is not null then raise exception 'cms.invalid_selection'; end if;
      update cms.contact_delivery set recipient=lower(btrim(payload#>>'{delivery,recipient}')),revision=revision+1
        where singleton and revision=(payload#>>'{delivery,revision}')::bigint;
      if not found then raise exception 'cms.review_changed'; end if;
    end if;
    select * into strict delivery from cms.contact_delivery where singleton;
    result:=result || jsonb_build_object('delivery',jsonb_build_object(
      'recipient',delivery.recipient,'revision',delivery.revision));
  end if;
  if setting.singleton is null then select * into strict setting from cms.site_availability; end if;
  return result || jsonb_build_object('maintenance',
    jsonb_build_object('enabled',setting.enabled,'revision',setting.revision));
end $$;
notify pgrst,'reload schema';
