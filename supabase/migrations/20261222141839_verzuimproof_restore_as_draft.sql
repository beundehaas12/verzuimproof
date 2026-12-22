-- Prepare the previous publication as drafts. No publication or loss of newer work.
create function cms.prepare_restore() returns void
language plpgsql set search_path = '' as $$
declare changes jsonb; last_id uuid;
begin
  if cms.live_order()<=1 then raise exception 'cms.no_history'; end if;
  select id into strict last_id from cms.releases where applied_order=cms.live_order();
  if exists(select from cms.items where draft_id is not null or (intent='remove' and live_id is not null))
    then raise exception 'cms.unsaved_drafts'; end if;
  if exists(select from cms.release_changes c join cms.media_uses u on u.revision_id=c.previous_id
       join cms.assets a on a.id=u.asset_id where c.release_id=last_id and a.archived_at is not null)
    then raise exception 'cms.archived_image'; end if;
  select jsonb_agg(case when c.previous_id is null then
      jsonb_build_object('id',i.id,'lock',i.lock_version,'intent','remove')
    else jsonb_build_object('id',i.id,'lock',i.lock_version,'intent','publish',
      'data',cms.read_revision(c.previous_id)||jsonb_build_object('based_on_id',c.previous_id)) end)
    into changes from cms.release_changes c join cms.items i on i.id=c.item_id where c.release_id=last_id;
  perform cms.edit_batch(changes);
end $$;
revoke all on function cms.prepare_restore() from public,anon,authenticated,service_role;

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
