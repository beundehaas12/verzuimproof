-- One pre-approved address, inserted separately. Never expose the address via the Data API.
alter table cms.members add column activation_email text;
alter table cms.members add constraint activation_requires_disabled_member
  check (activation_email is null or (user_id is null and disabled_at is not null
    and activation_email=lower(btrim(activation_email)) and activation_email like '%_@_%._%'));
create unique index sole_provisioned_admin on cms.members ((true))
  where disabled_at is null or activation_email is not null;

create or replace function cms.member_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='DELETE' then raise exception 'cms.disable_member_instead'; end if;
  if new.id<>old.id or (new.user_id is distinct from old.user_id and new.user_id is not null
    and not (old.user_id is null and old.activation_email is not null and
             new.activation_email is null and new.disabled_at is null)) then
    raise exception 'cms.member_identity';
  end if;
  return new;
end $$;

-- PostgREST verifies the bearer token. Independently check the corresponding Auth session,
-- verified account and single pending address. An unrelated or revoked session yields false.
create function cms.check_admin_session() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  account uuid:=auth.uid();
  sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
  identity_email text;
  registered_at timestamptz;
  sent_at timestamptz;
  member_id uuid;
begin
  if account is null or sid is null then return false; end if;
  select lower(u.email),u.created_at,u.confirmation_sent_at into identity_email,registered_at,sent_at
    from auth.users u join auth.sessions s on s.user_id=u.id and s.id=sid
    where u.id=account and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and s.oauth_client_id is null and (s.not_after is null or s.not_after>now());
  if not found then return false; end if;
  if exists (select from cms.members where user_id=account and disabled_at is null and role='owner')
    then return true; end if;
  if sent_at is null then return false; end if;
  update cms.members set user_id=account,disabled_at=null,activation_email=null
    where activation_email=identity_email and user_id is null and role='owner'
      and created_at<=registered_at and created_at<=sent_at
    returning id into member_id;
  if not found then return false; end if;
  insert into cms.activity(actor_id,subject_member_id,event)
    values(member_id,member_id,'owner.activated');
  return true;
end $$;

-- Resolve the private function at definition time, without granting schema usage or table access.
create function public.vp_admin_session() returns boolean
language sql security invoker set search_path = ''
begin atomic
  select cms.check_admin_session();
end;

revoke all on function cms.check_admin_session(),public.vp_admin_session()
  from public,anon,authenticated,service_role;
grant execute on function cms.check_admin_session(),public.vp_admin_session() to authenticated;
notify pgrst, 'reload schema';
