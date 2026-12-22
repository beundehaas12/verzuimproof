-- Keep revision first for reverse lookups. The same item/revision pair remains mandatory.
-- Swap the declaration order, rather than adding indexes that duplicate the item PK.
alter table cms.items
  drop constraint items_id_live_id_fkey,
  drop constraint items_id_draft_id_fkey,
  add constraint items_live_identity_fk foreign key (live_id,id) references cms.revisions(id,item_id),
  add constraint items_draft_identity_fk foreign key (draft_id,id) references cms.revisions(id,item_id);

-- Keep a discarded version for audit and recovery. The live pointer is untouched.
create function cms.discard_draft(item uuid, expected bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m cms.members := cms.require_actor(array['owner']); i cms.items;
begin
  select * into strict i from cms.items where id=item for update;
  if i.lock_version is distinct from expected or i.draft_id is null then
    raise exception 'cms.version_conflict';
  end if;
  update cms.revisions set sealed_at=clock_timestamp() where id=i.draft_id and sealed_at is null;
  if not found then raise exception 'cms.not_a_draft'; end if;
  update cms.items set draft_id=null, lock_version=lock_version+1, updated_at=clock_timestamp() where id=i.id;
  insert into cms.activity(actor_id,event,item_id,revision_id) values(m.id,'draft.discarded',i.id,i.draft_id);
  return i.draft_id;
end $$;

revoke all on function cms.discard_draft(uuid,bigint) from public, anon, authenticated, service_role;
grant execute on function cms.discard_draft(uuid,bigint) to vp_cms;
