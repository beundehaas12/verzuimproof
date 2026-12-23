-- Availability is independent of every content release, including scheduled ones.
create table cms.site_availability (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  revision bigint not null default 0
);
alter table cms.site_availability enable row level security;
revoke all on cms.site_availability from public, anon, authenticated, service_role;
insert into cms.site_availability default values;

-- Only the owner may change the switch. A stale browser must not undo a newer decision.
create function cms.manage_website(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; setting cms.site_availability;
begin
  if command='maintenance' then
    if cms.check_admin_session() is not true then
      raise exception 'cms.access_denied' using errcode='42501';
    end if;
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
  end if;
  if setting.singleton is null then select * into strict setting from cms.site_availability; end if;
  return result || jsonb_build_object('maintenance',
    jsonb_build_object('enabled',setting.enabled,'revision',setting.revision));
end $$;

-- Resolve the gate in the original publication lookup. In maintenance mode the
-- visitor gets only the live phone number and supported languages, never a snapshot.
create function cms.website_access(requested text,number integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare paused boolean;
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
  return cms.localized_website(requested,number);
end $$;

create or replace function public.vp_cms(command text,payload jsonb) returns jsonb
language sql security invoker set search_path = ''
begin atomic select cms.manage_website(command,payload); end;
create or replace function public.vp_website(requested text,number integer default 1) returns jsonb
language sql stable security invoker set search_path = ''
begin atomic select cms.website_access(requested,number); end;

revoke all on function cms.manage_website(text,jsonb),cms.website_access(text,integer),
  cms.workspace_action(text,jsonb),cms.localized_website(text,integer),
  public.vp_cms(text,jsonb),public.vp_website(text,integer) from public,anon,authenticated,service_role;
grant execute on function cms.manage_website(text,jsonb),public.vp_cms(text,jsonb) to authenticated;
grant execute on function cms.website_access(text,integer),public.vp_website(text,integer) to anon,authenticated;
notify pgrst,'reload schema';
