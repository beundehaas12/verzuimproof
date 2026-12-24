-- Run as postgres. No user account, file, registration or maintenance change is committed.
begin;
set local statement_timeout='10s';
do $$
declare
  input jsonb:='{"firstName":"Test","lastName":"Voorbeeld","email":"expert-check@example.invalid","phone":"+31612345678","version":"expert-pool-v1","consent":true,"language":"nl"}';
  token text;
  expert_id uuid;
begin
  if has_table_privilege('anon','cms.experts','select') or has_table_privilege('authenticated','cms.experts','select')
    or has_function_privilege('anon','cms.can_delete_cv(text)','execute')
    or not has_function_privilege('authenticated','cms.can_delete_cv(text)','execute')
    or not has_table_privilege('authenticated','storage.objects','delete')
    or not exists(select from pg_policies where schemaname='storage' and tablename='objects'
      and policyname='vp_owner_cv_delete' and cmd='DELETE' and roles='{authenticated}')
    or not exists(select from cron.job where jobname='vp-expire-experts' and active and schedule='15 2 * * 0')
    or has_function_privilege('anon','public.vp_cms(text,jsonb)','execute')
    or has_function_privilege('authenticated','public.vp_cleanup_paths(text)','execute')
    or not exists(select from storage.buckets where id='vp-expert-cvs' and public=false and file_size_limit=3145728 and allowed_mime_types=array['application/pdf'])
    then raise exception 'incorrect permissions'; end if;
  select encode(sha256(convert_to('vp-experts-v1:'||route_key::text,'UTF8')),'hex') into token from cms.contact_delivery;
  update cms.site_availability set enabled=true;
  if public.vp_expert_registration(token,input) is not null then raise exception 'maintenance'; end if;
  update cms.site_availability set enabled=false;
  if public.vp_expert_registration('invalid',input) is not null then raise exception 'server proof'; end if;
  begin
    perform public.vp_expert_registration(token,input-'consent');
    raise exception 'consent missing';
  exception when others then if sqlerrm<>'expert.invalid' then raise; end if; end;
  expert_id:=public.vp_expert_registration(token,input)::uuid;
  if not exists(
    select from cms.experts where id=expert_id
      and extract(isodow from expires_at at time zone 'UTC')=7
      and (expires_at at time zone 'UTC')::time=time '02:15:00'
      and (expires_at at time zone 'UTC')<=(consented_at at time zone 'UTC')+interval '1 year'
      and (expires_at at time zone 'UTC')>(consented_at at time zone 'UTC')+interval '1 year -7 days'
  ) then raise exception 'weekly expiry outside consent period'; end if;
  if cms.can_upload_cv(expert_id||'.pdf') is not true or cms.can_upload_cv('other.pdf') is true or
    cms.can_read_cv(expert_id||'.pdf') is true then raise exception 'invalid path permissions'; end if;
  update cms.experts set consented_at=now()-interval '11 minutes' where id=expert_id;
  if cms.can_upload_cv(expert_id||'.pdf') then raise exception 'expired upload'; end if;
  perform cms.purge_experts();
  if exists(select from cms.experts where id=expert_id) then raise exception 'partial registration retained'; end if;
  perform set_config('storage.operation','storage.object.delete_many',true);
  if cms.can_delete_cv(expert_id||'.pdf') is not false then raise exception 'missing owner check'; end if;
  perform set_config('storage.operation','storage.object.get_authenticated',true);
  if cms.can_delete_cv(expert_id||'.pdf') is not false then raise exception 'download after deletion'; end if;
end $$;
set local role anon;
do $$
begin
  if public.vp_expert_registration('invalid','{}') is not null then raise exception 'anonymous'; end if;
end $$;
set local role authenticated;
do $$
begin
  begin
    perform public.vp_cms('experts','{}');
    raise exception 'list without owner session';
  exception when insufficient_privilege then if sqlerrm<>'cms.access_denied' then raise; end if; end;
  begin
    perform public.vp_cms('expert_expiry','{}');
    raise exception 'expiry count without owner session';
  exception when insufficient_privilege then if sqlerrm<>'cms.access_denied' then raise; end if; end;
  begin
    perform public.vp_cms('expert_remove','{}');
    raise exception 'delete without owner session';
  exception when insufficient_privilege then if sqlerrm<>'cms.access_denied' then raise; end if; end;
end $$;
set local role service_role;
do $$
begin
  if public.vp_cleanup_paths('invalid') is not null then raise exception 'cleanup permission'; end if;
end $$;
reset role;
select 'ok' as expert_checks;
rollback;
