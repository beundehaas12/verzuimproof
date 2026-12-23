-- Physical deletion goes through the Storage API under the owner's session.
-- Keep a tombstone for immutable revisions and activity. An archive alone
-- (including one submitted by an older tab) never authorizes destruction.
alter table cms.assets add column delete_requested_at timestamptz;
alter table cms.assets add constraint delete_only_archived_uploads check (
  delete_requested_at is null or (archived_at is not null and bucket='vp-images'
    and object_path='uploads/'||id::text||'.webp')
);

create function cms.image_in_use(asset uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from cms.media_uses u where u.asset_id=asset and (
      exists(select from cms.items i where u.revision_id in (i.draft_id,i.live_id))
      or exists(select from cms.release_changes c join cms.releases r on r.id=c.release_id
        where r.state='pending' and u.revision_id in (c.previous_id,c.next_id))
    )
  )
$$;

-- Called after the normal workspace version check and exclusive edit lock.
create function cms.queue_image_delete(asset uuid) returns void
language plpgsql set search_path = '' as $$
declare m cms.members:=cms.require_actor(array['owner']); a cms.assets;
begin
  select * into a from cms.assets where id=asset and bucket='vp-images'
    and object_path='uploads/'||asset::text||'.webp' for update;
  if not found then raise exception 'cms.invalid_selection'; end if;
  if cms.image_in_use(asset) then raise exception 'cms.in_use'; end if;
  if a.delete_requested_at is not null then return; end if;
  update cms.assets set archived_at=coalesce(archived_at,now()),delete_requested_at=now() where id=asset;
  insert into cms.activity(actor_id,event,asset_id) values(m.id,'image.delete_requested',asset);
end $$;

-- A new draft cannot reattach a file while its Storage request is in flight.
create function cms.guard_deleted_image() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform from cms.assets where id=new.asset_id and delete_requested_at is null for share;
  if not found then raise exception 'cms.archived_image'; end if;
  return new;
end $$;
create trigger reject_deleted_image before insert or update of asset_id on cms.media_uses
  for each row execute function cms.guard_deleted_image();

create function cms.can_delete_image(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select cms.check_admin_session() and exists (
    select from cms.assets a where a.bucket='vp-images' and a.object_path=object_name
      and a.object_path='uploads/'||a.id::text||'.webp'
      and a.archived_at is not null and a.delete_requested_at is not null
      and not cms.image_in_use(a.id)
  )
$$;
revoke all on function cms.image_in_use(uuid),cms.queue_image_delete(uuid),cms.guard_deleted_image(),
  cms.can_delete_image(text) from public,anon,authenticated,service_role;
grant execute on function cms.can_delete_image(text) to authenticated;
create policy vp_owner_delete_confirmed_upload on storage.objects for delete to authenticated
  using (bucket_id='vp-images' and cms.can_delete_image(name));

-- Only return confirmed deletions for as long as the object still exists.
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
       'bucket',a.bucket,'archived',a.archived_at is not null,
       'deleting',a.delete_requested_at is not null,
       'history',exists(select from cms.media_uses u where u.asset_id=a.id))
       order by a.created_at desc,a.id) from cms.assets a
       where a.delete_requested_at is null or exists(select from storage.objects o
         where o.bucket_id=a.bucket and o.name=a.object_path)),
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
  if command in ('commit','publish') and exists(select from cms.releases where request_key=(payload->>'request')::uuid)
    then return cms.editor_workspace(); end if;
  if payload->>'version' is distinct from cms.review_token() then raise exception 'cms.review_changed'; end if;
  if command='delete_image' then
    perform cms.queue_image_delete((payload->>'id')::uuid);
    return cms.editor_workspace();
  end if;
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
