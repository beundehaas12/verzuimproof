-- Deferred checks can run after the editor RPC has returned to the calling role.
-- The trigger only reads the two qualified private tables. Keep it trigger-only.
alter function cms.validate_pointers() set search_path = '';
revoke all on function cms.validate_pointers() from public, anon, authenticated, service_role;
alter function cms.validate_pointers() security definer;
