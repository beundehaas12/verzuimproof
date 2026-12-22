-- Leave unchanged, older article bodies out of the editor's initial response.
-- The compact index retains actual button placements and media references.
create function cms.catalogue_ids() returns table(id uuid)
language sql stable set search_path = '' as $$
  select i.id from cms.items i join cms.documents d on d.revision_id=i.live_id
  where i.kind='article' and i.intent='publish' and i.draft_id is null and i.archived_at is null
    and not exists(select from cms.release_changes c join cms.releases r on r.id=c.release_id
        where c.item_id=i.id and r.state='pending')
  order by d.sort_time desc,i.id offset 12
$$;

create function cms.catalogue_part(after_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  with part as (select id from cms.catalogue_ids() where after_id is null or id>after_id order by id limit 400)
  select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'key',i.stable_key,'lock',i.lock_version,'intent',i.intent,
    'live',jsonb_build_object('compact',true,'kind','article','stable_key',i.stable_key,'template','article',
      'translations',(select jsonb_agg(jsonb_build_object('locale',t.locale,'copy',t.copy))
        from cms.translations t where t.revision_id=i.live_id),
      'documents',jsonb_build_array(to_jsonb(d)-'revision_id'),
      'document_locales',(select jsonb_agg(jsonb_build_object('locale',dl.locale,'path',dl.path))
        from cms.document_locales dl where dl.revision_id=i.live_id),
      'media_uses',(select jsonb_agg(to_jsonb(u)-'revision_id') from cms.media_uses u where u.revision_id=i.live_id),
      'media_texts',(select jsonb_agg(to_jsonb(t)-'revision_id') from cms.media_texts t where t.revision_id=i.live_id),
      'blocks',(select jsonb_agg(to_jsonb(b)-'revision_id') from cms.blocks b where b.revision_id=i.live_id and b.kind='cta')
    )
  ) order by i.id),'[]'::jsonb)) from part p join cms.items i on i.id=p.id join cms.documents d on d.revision_id=i.live_id
$$;

create or replace function cms.editor_workspace() returns jsonb
language sql stable set search_path = '' as $$
  with compact as materialized (select id from cms.catalogue_ids()), scheduled as (
    select c.item_id,c.next_id from cms.release_changes c join cms.releases r on r.id=c.release_id
    where r.state='pending'
  )
  select jsonb_build_object(
    'compact',(select count(*) from compact),'version',cms.review_token(),'base',cms.live_order(),
    'published',(select max(applied_at) from cms.releases),
    'jobs',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'due',r.scheduled_at,
       'state',r.state,'failure',r.failure_code) order by r.scheduled_at)
       from cms.releases r where r.state='pending' or (r.state='failed' and r.base_order=cms.live_order())), '[]'),
    'assets',(select jsonb_agg(jsonb_build_object('id',a.id,'name',a.original_name,'path',a.object_path,
       'bucket',a.bucket,'archived',a.archived_at is not null) order by a.created_at desc,a.id) from cms.assets a),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'key',i.stable_key,'lock',i.lock_version,
       'intent',i.intent,'live',cms.read_revision(i.live_id),'draft',cms.read_revision(i.draft_id),
       'scheduled',cms.read_revision(s.next_id)) order by i.created_at,i.stable_key)
      from cms.items i left join scheduled s on s.item_id=i.id where i.archived_at is null and not exists(select from compact where id=i.id))
  )
$$;


create or replace function cms.workspace_action(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i cms.items; chosen jsonb; job uuid; rec record;
begin
  if cms.check_admin_session() is not true then raise exception 'cms.access_denied' using errcode='42501'; end if;
  if command='read' then return cms.editor_workspace(); end if;
  if command in ('catalogue','details') then
    if payload->>'version' is distinct from cms.review_token() then raise exception 'cms.review_changed'; end if;
    if command='catalogue' then return cms.catalogue_part((payload->>'after')::uuid); end if;
    if jsonb_array_length(payload->'ids')>40 then raise exception 'cms.invalid_selection'; end if;
    return jsonb_build_object('items',(select jsonb_agg(jsonb_build_object(
      'id',a.id,'key',a.stable_key,'lock',a.lock_version,'intent',a.intent,'live',cms.read_revision(a.live_id)))
      from cms.items a where a.kind='article' and a.live_id is not null and a.archived_at is null
        and a.id in (select value::uuid from jsonb_array_elements_text(payload->'ids'))));
  end if;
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
  if command='restore' then
    perform cms.prepare_restore();
  elsif command='discard' then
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
    perform cms.hide_unused(payload->'hide');
  else raise exception 'cms.unknown_action'; end if;
  return cms.editor_workspace();
end $$;


revoke all on function cms.workspace_action(text,jsonb) from public,anon,service_role;
grant execute on function cms.workspace_action(text,jsonb) to authenticated;

revoke all on function cms.catalogue_ids(),cms.catalogue_part(uuid),cms.editor_workspace()
  from public,anon,authenticated,service_role;
