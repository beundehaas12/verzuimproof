-- Resolve only the published footer address and the Dutch subject. A submission
-- never needs a complete page, a privileged API key or any stored visitor data.
create function cms.contact_route(topic_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('recipient',s.email,'subject',t.copy->>'title')
  from cms.items site
  join cms.site_versions s on s.revision_id=site.live_id
  join cms.items topic on topic.stable_key='topic.'||topic_key and topic.kind='topic'
  join cms.translations t on t.revision_id=topic.live_id and t.locale='nl'
  cross join cms.site_availability availability
  where site.stable_key='site.main' and site.archived_at is null and topic.archived_at is null
    and nullif(btrim(s.email),'') is not null and length(topic_key) between 1 and 120
    and (not availability.enabled or (auth.uid() is not null and cms.check_admin_session() is true))
$$;

create function public.vp_contact_route(topic_key text) returns jsonb
language sql stable security invoker set search_path = ''
begin atomic select cms.contact_route(topic_key); end;

revoke all on function cms.contact_route(text),public.vp_contact_route(text)
  from public,anon,authenticated,service_role;
grant execute on function cms.contact_route(text),public.vp_contact_route(text) to anon,authenticated;
notify pgrst,'reload schema';
