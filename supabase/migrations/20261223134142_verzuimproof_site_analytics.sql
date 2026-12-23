-- Analytics is a site setting, independent of publication and rollback.
-- A null ID disconnects GA4. Only an ID can be stored, never script content.
create table cms.site_analytics (
  singleton boolean primary key default true check (singleton),
  measurement_id text check (measurement_id ~ '^G-[A-Z0-9]{6,20}$'),
  revision bigint not null default 0
);
alter table cms.site_analytics enable row level security;
revoke all on cms.site_analytics from public,anon,authenticated,service_role;
insert into cms.site_analytics default values;

create or replace function cms.manage_website(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; setting cms.site_availability; delivery cms.contact_delivery; analytics cms.site_analytics;
begin
  if command in ('contact_key','maintenance','analytics') and cms.check_admin_session() is not true then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  if command='contact_key' then
    return (select jsonb_build_object('key',route_key) from cms.contact_delivery where singleton);
  elsif command='analytics' then
    if jsonb_typeof(payload->'measurementId') is distinct from 'string'
       or (payload->>'measurementId' <> '' and payload->>'measurementId' !~ '^G-[A-Z0-9]{6,20}$')
       or jsonb_typeof(payload->'revision') is distinct from 'number' then
      raise exception 'cms.invalid_selection';
    end if;
    update cms.site_analytics set measurement_id=nullif(payload->>'measurementId',''),revision=revision+1
      where singleton and revision=(payload->>'revision')::bigint returning * into analytics;
    if not found then raise exception 'cms.review_changed'; end if;
    return jsonb_build_object('measurementId',coalesce(analytics.measurement_id,''),'revision',analytics.revision);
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
    select * into strict analytics from cms.site_analytics where singleton;
    result:=result || jsonb_build_object('analytics',jsonb_build_object(
      'measurementId',coalesce(analytics.measurement_id,''),'revision',analytics.revision));
    select * into strict delivery from cms.contact_delivery where singleton;
    result:=result || jsonb_build_object('delivery',jsonb_build_object(
      'recipient',delivery.recipient,'revision',delivery.revision));
  end if;
  if setting.singleton is null then select * into strict setting from cms.site_availability; end if;
  return result || jsonb_build_object('maintenance',
    jsonb_build_object('enabled',setting.enabled,'revision',setting.revision));
end $$;

-- Include the optional ID in the existing visitor lookup. No separate browser request.
create or replace function cms.website_access(requested text,number integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare paused boolean; page jsonb; tag text;
begin
  select enabled into strict paused from cms.site_availability;
  if requested='maintenance' or (paused and (auth.uid() is null or cms.check_admin_session() is not true)) then
    return jsonb_build_object('status',503,'maintenance',true) ||
      coalesce((select jsonb_build_object('phone',s.phone_display,'tel',s.phone_e164,
        'languages',(select jsonb_agg(l.locale order by l.locale) from cms.site_languages l
          where l.revision_id=i.live_id))
        from cms.items i join cms.site_versions s on s.revision_id=i.live_id
        where i.kind='site' and i.stable_key='site.main'),'{}'::jsonb);
  end if;
  page:=cms.localized_website(requested,number);
  if not paused and requested <> 'sitemap' and page->>'status'='200' and auth.uid() is null then
    select measurement_id into tag from cms.site_analytics where singleton;
    if tag is not null then return page || jsonb_build_object('measurementId',tag); end if;
  end if;
  return page;
end $$;
