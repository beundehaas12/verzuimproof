-- Dashboard-created accounts with Auto Confirm have no confirmation_sent_at.
-- Retain the reserved email, confirmed identity, session and creation time checks.
create or replace function cms.check_admin_session() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  account uuid:=auth.uid();
  sid uuid:=nullif(auth.jwt()->>'session_id','')::uuid;
  identity_email text;
  registered_at timestamptz;
  member_id uuid;
begin
  if account is null or sid is null then return false; end if;
  select lower(u.email),u.created_at into identity_email,registered_at
    from auth.users u join auth.sessions s on s.user_id=u.id and s.id=sid
    where u.id=account and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and s.oauth_client_id is null and (s.not_after is null or s.not_after>now());
  if not found then return false; end if;
  if exists (select from cms.members where user_id=account and disabled_at is null and role='owner')
    then return true; end if;

  -- Only the pre-approved, confirmed address can claim the slot, once.
  update cms.members set user_id=account,disabled_at=null,activation_email=null
    where activation_email=identity_email and user_id is null and disabled_at is not null
      and role='owner' and created_at<=registered_at
    returning id into member_id;
  if not found then
    return exists(select from cms.members where user_id=account and disabled_at is null and role='owner');
  end if;
  insert into cms.activity(actor_id,subject_member_id,event)
    values(member_id,member_id,'owner.activated');
  return true;
end $$;

revoke all on function cms.check_admin_session() from public,anon,service_role;
grant execute on function cms.check_admin_session() to authenticated;
