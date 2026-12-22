-- Relational read model shared by the editor and release checks. No independent JSON copy.
create function cms.read_revision(rev uuid) returns jsonb
language sql stable strict set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'kind',i.kind,'stable_key',i.stable_key,'template',r.template,
    'internal_name',coalesce(r.editor_name,i.stable_key),'show_phone',r.show_phone,
    'plans',(select jsonb_agg(jsonb_build_object('id',p.id,'stable_key',p.stable_key))
      from cms.plan_versions v join cms.plans p on p.id=v.plan_id where v.revision_id=r.id),
    'translations',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.translations x where x.revision_id=r.id),
    'site_versions',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.site_versions x where x.revision_id=r.id),
    'site_languages',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.site_languages x where x.revision_id=r.id),
    'documents',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.documents x where x.revision_id=r.id),
    'document_locales',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.document_locales x where x.revision_id=r.id),
    'media_uses',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.media_uses x where x.revision_id=r.id),
    'media_texts',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.media_texts x where x.revision_id=r.id),
    'service_versions',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.service_versions x where x.revision_id=r.id),
    'plan_versions',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.plan_versions x where x.revision_id=r.id),
    'plan_texts',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.plan_texts x where x.revision_id=r.id),
    'blocks',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.blocks x where x.revision_id=r.id),
    'block_texts',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.block_texts x where x.revision_id=r.id),
    'sources',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.sources x where x.revision_id=r.id),
    'source_texts',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.source_texts x where x.revision_id=r.id),
    'actions',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.actions x where x.revision_id=r.id),
    'cta_versions',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.cta_versions x where x.revision_id=r.id),
    'menu_entries',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.menu_entries x where x.revision_id=r.id),
    'menu_texts',(select jsonb_agg(to_jsonb(x)-'revision_id'-'service_id') from cms.menu_texts x where x.revision_id=r.id)
  ))
  from cms.revisions r join cms.items i on i.id=r.item_id where r.id=rev
$$;

-- The review token covers additions, removals and scheduling as well as edited rows.
create function cms.review_token() returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(jsonb_build_array(
    (select jsonb_agg(jsonb_build_array(i.id,i.lock_version,i.intent) order by i.id) from cms.items i),
    (select jsonb_agg(jsonb_build_array(r.id,r.state) order by r.id) from cms.releases r),
    (select jsonb_agg(jsonb_build_array(a.id,a.archived_at) order by a.id) from cms.assets a)
  )::text,'UTF8')),'hex')
$$;

create function cms.editor_workspace() returns jsonb
language sql stable set search_path = '' as $$
  with scheduled as (
    select c.item_id,c.next_id from cms.release_changes c join cms.releases r on r.id=c.release_id
    where r.state='pending'
  )
  select jsonb_build_object(
    'version',cms.review_token(),'base',cms.live_order(),
    'published',(select max(applied_at) from cms.releases),
    'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'due',r.scheduled_at,
       'state',r.state,'failure',r.failure_code) order by r.scheduled_at)
       from cms.releases r where r.state='pending' or (r.state='failed' and r.base_order=cms.live_order())), '[]'),
    'assets',(select jsonb_agg(jsonb_build_object('id',a.id,'name',a.original_name,'path',a.object_path,
       'bucket',a.bucket,'archived',a.archived_at is not null) order by a.created_at desc,a.id) from cms.assets a),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'key',i.stable_key,'lock',i.lock_version,
       'intent',i.intent,'live',cms.read_revision(i.live_id),'draft',cms.read_revision(i.draft_id),
       'scheduled',cms.read_revision(s.next_id)) order by i.created_at,i.stable_key)
      from cms.items i left join scheduled s on s.item_id=i.id where i.archived_at is null)
  )
$$;

create function cms.edit_batch(changes jsonb) returns void
language plpgsql set search_path = '' set timezone = 'Europe/Amsterdam' as $$
declare m cms.members:=cms.require_actor(array['owner']); x jsonb; i cms.items; saved jsonb; d jsonb;
begin
  if jsonb_typeof(changes) is distinct from 'array' or
     (select count(distinct (value->>'id')::uuid) from jsonb_array_elements(changes))<>jsonb_array_length(changes)
    then raise exception 'cms.invalid_snapshot'; end if;
  -- Register identities first, so that new plans, CTAs and referencing articles can be saved together.
  for x in select value from jsonb_array_elements(changes) order by value->>'id' loop
    d:=x->'data';
    if d is not null and (x->>'lock')::bigint=0 then
      insert into cms.items(id,kind,stable_key,internal_name)
      values((x->>'id')::uuid,d->>'kind',d->>'stable_key',d->>'internal_name')
      on conflict (id) do nothing;
    end if;
  end loop;
  for x in select value from jsonb_array_elements(changes)
     order by case when value#>>'{data,kind}'='service' then 0 else 1 end,value->>'id' loop
    select * into strict i from cms.items where id=(x->>'id')::uuid for update;
    if i.lock_version is distinct from (x->>'lock')::bigint then raise exception 'cms.version_conflict'; end if;
    if x->>'intent'='remove' then
      if i.kind not in ('article','page','faq','topic','category','service','cta') or i.stable_key in ('page.home','page.library')
        then raise exception 'cms.fixed_component'; end if;
      if i.draft_id is not null then perform cms.discard_draft(i.id,i.lock_version); end if;
      update cms.items set intent='remove',lock_version=lock_version+1,updated_at=clock_timestamp() where id=i.id;
      insert into cms.activity(actor_id,event,item_id) values(m.id,'removal.requested',i.id);
    else
      d:=x->'data';
      if d->>'stable_key' is distinct from i.stable_key or d->>'kind' is distinct from i.kind
        then raise exception 'cms.identity_immutable'; end if;
      saved:=cms.save_draft(i.id,i.lock_version,d);
      update cms.revisions set editor_name=d->>'internal_name' where id=(saved->>'revision_id')::uuid;
      update cms.items set intent=x->>'intent' where id=i.id;
    end if;
  end loop;
end $$;

create function cms.workspace_action(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i cms.items; chosen jsonb; job uuid; rec record;
begin
  if cms.check_admin_session() is not true then raise exception 'cms.access_denied' using errcode='42501'; end if;
  if command='read' then return cms.editor_workspace(); end if;
  perform pg_advisory_xact_lock(834221,2);
  if command='publish' and exists(select from cms.releases where request_key=(payload->>'request')::uuid)
    then return cms.editor_workspace(); end if;
  if payload->>'version' is distinct from cms.review_token() then raise exception 'cms.review_changed'; end if;
  if command='cancel' then
    job:=(payload->>'id')::uuid;
    perform cms.cancel_release(job);
    -- Re-open a scheduled edition as editable copies. A sealed snapshot stays immutable.
    select jsonb_agg(jsonb_build_object('id',a.id,'lock',a.lock_version,'intent','publish',
           'data',cms.read_revision(c.next_id))) into chosen
      from cms.release_changes c join cms.items a on a.id=c.item_id
      where c.release_id=job and c.next_id is not null and a.draft_id is null;
    if chosen is not null then perform cms.edit_batch(chosen); end if;
    return cms.editor_workspace();
  end if;
  if exists(select from cms.releases where state='pending') then raise exception 'cms.scheduled'; end if;
  if command='discard' then
    for i in select * from cms.items where draft_id is not null order by id loop
      perform cms.discard_draft(i.id,i.lock_version);
    end loop;
    update cms.items set intent='publish',lock_version=lock_version+1 where intent<>'publish';
  elsif command in ('save','publish') then
    perform cms.edit_batch(payload->'changes');
    if command='publish' then
      select jsonb_agg(jsonb_build_object('item_id',id,'lock_version',lock_version,
        'revision_id',case when intent='publish' then draft_id end) order by id) into chosen
        from cms.items where (intent='publish' and draft_id is not null)
          or (intent in ('remove','keep') and live_id is not null);
      if chosen is null then raise exception 'cms.nothing_to_publish'; end if;
      perform cms.publish((payload->>'request')::uuid,(payload->>'base')::bigint,chosen,(payload->>'due')::timestamptz);
    end if;
  else raise exception 'cms.unknown_action'; end if;
  return cms.editor_workspace();
end $$;

create function public.vp_cms(command text,payload jsonb) returns jsonb
language sql security invoker set search_path = ''
begin atomic
  select cms.workspace_action(command,payload);
end;
revoke all on function cms.read_revision(uuid),cms.review_token(),cms.editor_workspace(),cms.edit_batch(jsonb),
  cms.workspace_action(text,jsonb),public.vp_cms(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function cms.workspace_action(text,jsonb),public.vp_cms(text,jsonb) to authenticated;
notify pgrst,'reload schema';
