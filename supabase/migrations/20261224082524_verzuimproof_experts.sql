-- Private registrations never enter the CMS workspace, published pages, media library or exports.
create table cms.experts (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (length(btrim(first_name)) between 1 and 80 and first_name !~ '[[:cntrl:]<>]'),
  last_name text not null check (length(btrim(last_name)) between 1 and 80 and last_name !~ '[[:cntrl:]<>]'),
  email text not null check (email=lower(btrim(email)) and length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  phone text not null check (phone ~ '^\+?[0-9 ().-]{7,29}$' and length(regexp_replace(phone,'[^0-9]','','g')) between 7 and 15),
  language text not null check (language in ('nl','en')),
  consent_version text not null check (consent_version='expert-pool-v1'),
  consented_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '1 year'
);
create index experts_expiry on cms.experts(expires_at);
create index experts_recent on cms.experts(consented_at desc,id);
alter table cms.experts enable row level security;
revoke all on cms.experts from public,anon,authenticated,service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('vp-expert-cvs','vp-expert-cvs',false,3145728,array['application/pdf']);

-- Only the website server can reserve a new, unguessable object name. The proof
-- cannot read other applications or be reused to look up a mail recipient.
create function cms.register_expert(proof text,details jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare registration uuid;
begin
  if not exists (
    select from cms.contact_delivery d cross join cms.site_availability a
    where d.singleton and a.singleton
      and encode(sha256(convert_to('vp-experts-v1:'||d.route_key::text,'UTF8')),'hex')=proof
      and (not a.enabled or cms.check_admin_session() is true)
  ) then return null; end if;
  if details->'consent' is distinct from 'true'::jsonb or details->>'version' is distinct from 'expert-pool-v1'
    then raise exception 'expert.invalid'; end if;
  -- Bound usage across server instances. Never overwrite an existing CV by email.
  perform pg_advisory_xact_lock(hashtext('vp-expert-intake'));
  if (select count(*) from cms.experts where consented_at>now()-interval '1 hour')>=40
    or (select count(*) from cms.experts where consented_at>now()-interval '1 day' and email=details->>'email')>=3
    then return 'limited'; end if;
  insert into cms.experts(first_name,last_name,email,phone,language,consent_version)
  values(details->>'firstName',details->>'lastName',details->>'email',details->>'phone',details->>'language',details->>'version')
    returning id into registration;
  return registration::text;
end $$;
create function public.vp_expert_registration(proof text,details jsonb) returns text
language sql security invoker set search_path=''
begin atomic select cms.register_expert(proof,details); end;
revoke all on function cms.register_expert(text,jsonb),public.vp_expert_registration(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function cms.register_expert(text,jsonb),public.vp_expert_registration(text,jsonb) to anon,authenticated;

create function cms.can_upload_cv(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select from cms.experts where consented_at>now()-interval '5 minutes' and id::text||'.pdf'=path)
$$;
create function cms.can_read_cv(path text) returns boolean
language sql stable security definer set search_path='' as $$
  select cms.check_admin_session() is true and exists (
    select from cms.experts where expires_at>now() and id::text||'.pdf'=path)
$$;
revoke all on function cms.can_upload_cv(text),cms.can_read_cv(text) from public,anon,authenticated,service_role;
grant execute on function cms.can_upload_cv(text) to anon;
grant execute on function cms.can_read_cv(text) to authenticated;
create policy vp_reserved_cv_insert on storage.objects for insert to anon
  with check (bucket_id='vp-expert-cvs' and cms.can_upload_cv(name));
create policy vp_owner_cv_download on storage.objects for select to authenticated
  using (bucket_id='vp-expert-cvs' and cms.can_read_cv(name));

create function cms.manage_experts(command text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare term text:=lower(btrim(coalesce(payload->>'query','')));
  skip_rows int:=coalesce((payload->>'offset')::int,0);
  result jsonb;
begin
  if cms.check_admin_session() is not true then raise exception 'cms.access_denied' using errcode='42501'; end if;
  if command='expert_remove' then
    delete from cms.experts where id=(payload->>'id')::uuid;
    return jsonb_build_object('removed',found);
  end if;
  if command<>'experts' or length(term)>254 or skip_rows<0 then raise exception 'cms.invalid_selection'; end if;
  with matches as materialized (
    select e.* from cms.experts e
    where e.expires_at>now() and exists (
      select from storage.objects o where o.bucket_id='vp-expert-cvs' and o.name=e.id::text||'.pdf'
        and o.metadata->>'mimetype'='application/pdf' and (o.metadata->>'size')::bigint between 1 and 3145728)
      and (term='' or strpos(lower(e.first_name||' '||e.last_name||' '||e.email||' '||e.phone),term)>0)
  )
  select jsonb_build_object('total',(select count(*) from matches),
    'rows',coalesce(jsonb_agg(r order by r.consented_at desc,r.id),'[]'::jsonb)) into result
    from (select * from matches order by consented_at desc,id limit 30 offset skip_rows) r;
  return result;
end $$;
create or replace function public.vp_cms(command text,payload jsonb) returns jsonb
language sql security invoker set search_path=''
begin atomic
  select case when command in ('experts','expert_remove') then cms.manage_experts(command,payload)
    when command in ('newsletter','newsletter_remove') then cms.manage_newsletter(command,payload)
    else cms.manage_website(command,payload) end;
end;
revoke all on function cms.manage_experts(text,jsonb),public.vp_cms(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function cms.manage_experts(text,jsonb),public.vp_cms(text,jsonb) to authenticated;

-- Revocation and expiry immediately cut off downloads. Physical deletion uses
-- Storage's API. The next run retries leftovers, even after a failed HTTP request.
create extension if not exists pg_net with schema extensions;
select vault.create_secret(gen_random_uuid()::text,'vp_expert_cleanup');
create function cms.orphan_cvs() returns setof text
language sql stable security definer set search_path='' as $$
  select o.name from storage.objects o where o.bucket_id='vp-expert-cvs'
    and not exists(select from cms.experts e where e.id::text||'.pdf'=o.name)
    order by o.created_at limit 100
$$;
create function cms.cleanup_paths(ticket text) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when exists(select from vault.decrypted_secrets where name='vp_expert_cleanup' and decrypted_secret=ticket)
    then (select coalesce(jsonb_agg(path),'[]'::jsonb) from cms.orphan_cvs() path) end
$$;
create function public.vp_cleanup_paths(ticket text) returns jsonb
language sql security invoker set search_path=''
begin atomic select cms.cleanup_paths(ticket); end;
revoke all on function cms.orphan_cvs(),cms.cleanup_paths(text),public.vp_cleanup_paths(text) from public,anon,authenticated,service_role;
grant execute on function cms.cleanup_paths(text),public.vp_cleanup_paths(text) to service_role;
create function cms.purge_experts() returns void
language plpgsql security invoker set search_path='' as $$
begin
  delete from cms.experts e where expires_at<=now() or (
    consented_at<=now()-interval '10 minutes' and not exists(
      select from storage.objects o where o.bucket_id='vp-expert-cvs' and o.name=e.id::text||'.pdf'
        and o.metadata->>'mimetype'='application/pdf' and (o.metadata->>'size')::bigint between 1 and 3145728));
  if exists(select from cms.orphan_cvs()) then
    perform net.http_post(
      url:='https://nosdxjvxfibcbcsjchms.supabase.co/functions/v1/purge-expert-cvs',
      headers:=jsonb_build_object('Content-Type','application/json','x-cleanup-ticket',
        (select decrypted_secret from vault.decrypted_secrets where name='vp_expert_cleanup')),
      body:='{}'::jsonb,timeout_milliseconds:=15000);
  end if;
end $$;
revoke all on function cms.purge_experts() from public,anon,authenticated,service_role;
select cron.schedule('vp-expire-experts','*/5 * * * *','select cms.purge_experts()');
notify pgrst,'reload schema';
