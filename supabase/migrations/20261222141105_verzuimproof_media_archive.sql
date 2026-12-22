-- Uploading an unplaced photo does not invalidate another in-progress edit.
create or replace function cms.review_token() returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(jsonb_build_array(
    (select jsonb_agg(jsonb_build_array(i.id,i.lock_version,i.intent) order by i.id) from cms.items i),
    (select jsonb_agg(jsonb_build_array(r.id,r.state) order by r.id) from cms.releases r),
    (select jsonb_agg(a.id order by a.id) from cms.assets a where a.archived_at is not null)
  )::text,'UTF8')),'hex')
$$;

create function cms.hide_unused(names jsonb) returns void
language plpgsql set search_path = '' as $$
declare m cms.members:=cms.require_actor(array['owner']); file text; aid uuid;
begin
  for file in select jsonb_array_elements_text(names) loop
    select id into strict aid from cms.assets where original_name=file and object_path like 'uploads/%' for update;
    if exists(select from cms.media_uses u join cms.items i on u.revision_id in (i.draft_id,i.live_id)
       where u.asset_id=aid) then raise exception 'cms.in_use'; end if;
    update cms.assets set archived_at=clock_timestamp() where id=aid;
    insert into cms.activity(actor_id,event,asset_id) values(m.id,'image.archived',aid);
  end loop;
end $$;
revoke all on function cms.hide_unused(jsonb),cms.review_token() from public,anon,authenticated,service_role;

create or replace function cms.workspace_action(command text,payload jsonb) returns jsonb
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
    perform cms.hide_unused(payload->'hide');
  else raise exception 'cms.unknown_action'; end if;
  return cms.editor_workspace();
end $$;


revoke all on function cms.workspace_action(text,jsonb) from public,anon,service_role;
grant execute on function cms.workspace_action(text,jsonb) to authenticated;
