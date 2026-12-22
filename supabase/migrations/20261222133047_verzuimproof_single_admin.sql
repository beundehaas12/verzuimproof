-- Single administrator. No account-management procedure or invitation API.
-- Provision one verified Auth UID out of band after the owner has been selected.
drop function cms.manage_member(uuid,text,text,boolean);
alter table cms.members add constraint owner_only check (role='owner');
create unique index single_active_owner on cms.members ((true)) where disabled_at is null;

-- Emergency revocation remains possible for the database operator.
-- Never recycle an identity in the audit history.
create or replace function cms.member_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='DELETE' then raise exception 'cms.disable_member_instead'; end if;
  if new.id<>old.id or (new.user_id is distinct from old.user_id and new.user_id is not null)
    then raise exception 'cms.member_identity'; end if;
  return new;
end $$;

-- Cover both sides of the composite version pointers without retaining duplicate indexes.
create index items_live_identity on cms.items (live_id,id);
create index items_draft_identity on cms.items (draft_id,id);
drop index cms.items_live_id_idx, cms.items_draft_id_idx;

-- Restrict management operations to the active owner even on future role changes.
create or replace function cms.require_actor(allowed text[]) returns cms.members
language plpgsql stable set search_path = '' as $$
declare m cms.members := cms.actor();
begin
  if m.id is null or m.role<>'owner' or not ('owner'=any(allowed)) then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  return m;
end $$;

revoke all on all functions in schema cms from public, anon, authenticated, service_role;
