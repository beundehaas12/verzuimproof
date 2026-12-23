-- Google now also supplies GTM container IDs for new Analytics installations.
-- Keep validation at the database boundary for both supported tag types.
alter table cms.site_analytics drop constraint site_analytics_measurement_id_check,
  add constraint site_analytics_measurement_id_check
    check (measurement_id ~ '^(G|GTM)-[A-Z0-9]{6,20}$');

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
       or (payload->>'measurementId' <> '' and payload->>'measurementId' !~ '^(G|GTM)-[A-Z0-9]{6,20}$')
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
