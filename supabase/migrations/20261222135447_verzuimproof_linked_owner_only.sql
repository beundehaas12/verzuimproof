-- Provisioning is now manual. Signing in only checks the already linked identity.
create or replace function cms.check_admin_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from cms.members m
      join auth.users u on u.id=m.user_id
      join auth.sessions s on s.user_id=u.id and s.id=nullif(auth.jwt()->>'session_id','')::uuid
    where m.user_id=auth.uid() and m.role='owner' and m.disabled_at is null
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and s.oauth_client_id is null and (s.not_after is null or s.not_after>now())
  )
$$;
revoke all on function cms.check_admin_session() from public,anon,service_role;
grant execute on function cms.check_admin_session() to authenticated;
