-- Ordinary editor saves carry an explicit set of item identities. Never expand
-- an empty selection to the entire workspace. Keep the legacy batch endpoint for
-- older clients and deliberate restoration of a previous edition.
create function cms.item_selection(ids jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('item_id',id,'lock_version',lock_version,
    'revision_id',case when intent='publish' then draft_id end) order by id)
  from cms.items
  where archived_at is null and id in (select value::uuid from jsonb_array_elements_text(ids))
    and ((intent='publish' and draft_id is not null)
      or (intent in ('remove','keep') and live_id is not null))
$$;
revoke all on function cms.item_selection(jsonb) from public,anon,authenticated,service_role;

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
  if command in ('commit','publish') and exists(select from cms.releases where request_key=(payload->>'request')::uuid)
    then return cms.editor_workspace(); end if;
  if payload->>'version' is distinct from cms.review_token() then raise exception 'cms.review_changed'; end if;
  if command='cancel' then
    job:=(payload->>'id')::uuid;
    perform cms.cancel_release(job);
    -- Re-open a scheduled edition as editable copies. A sealed snapshot stays immutable.
    select jsonb_agg(jsonb_build_object('id',a.id,'lock',a.lock_version,'intent',
           case when a.live_id is null and a.kind in ('article','page') then 'keep' else 'publish' end,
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
  elsif command in ('save','commit','publish') then
    perform cms.edit_batch(payload->'changes');
    if command='commit' then
      if jsonb_typeof(payload->'ids') is distinct from 'array' or payload->>'request' is null
        then raise exception 'cms.invalid_selection'; end if;
      chosen:=cms.item_selection(payload->'ids');
      if chosen is not null then
        perform cms.publish((payload->>'request')::uuid,(payload->>'base')::bigint,chosen,(payload->>'due')::timestamptz);
      elsif payload->>'due' is not null then raise exception 'cms.nothing_to_publish';
      end if;
    elsif command='publish' then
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
