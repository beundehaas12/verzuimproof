-- The dashboard first removes the registration via vp_cms. Storage.remove()
-- needs SELECT as well as DELETE, but a detached CV must never be readable.
create function cms.can_delete_cv(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select case when storage.allow_only_operation('storage.object.delete_many')
    and path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.]pdf$'
    then cms.check_admin_session() is true and not exists (
      select from cms.experts e where e.id=left(path,36)::uuid
    )
    else false end
$$;
revoke all on function cms.can_delete_cv(text) from public,anon,authenticated,service_role;
grant execute on function cms.can_delete_cv(text) to authenticated;

alter policy vp_owner_cv_download on storage.objects
  using (bucket_id='vp-expert-cvs' and (cms.can_read_cv(name) or cms.can_delete_cv(name)));
create policy vp_owner_cv_delete on storage.objects for delete to authenticated
  using (bucket_id='vp-expert-cvs' and cms.can_delete_cv(name));

-- Round the one-year deadline down to the last Sunday 02:15 UTC. The dashboard
-- and the read policy already use expires_at, even if a cleanup run fails.
alter table cms.experts alter column expires_at set default (
  date_bin(interval '7 days', (now() at time zone 'UTC') + interval '1 year',
           timestamp '2000-01-02 02:15') at time zone 'UTC'
);
update cms.experts
  set expires_at=date_bin(interval '7 days',expires_at,timestamptz '2000-01-02 02:15+00')
  where expires_at>now();

-- A weekly run can cover eight intake days around leap day (40/hour).
-- The cleanup function splits the result into Storage requests of at most 1,000.
create or replace function cms.orphan_cvs() returns setof text
language sql stable security definer set search_path='' as $$
  select o.name from storage.objects o where o.bucket_id='vp-expert-cvs'
    and not exists(select from cms.experts e where e.id::text||'.pdf'=o.name)
    order by o.created_at limit 8000
$$;

select cron.alter_job(jobid, schedule := '15 2 * * 0')
  from cron.job where jobname='vp-expire-experts';
