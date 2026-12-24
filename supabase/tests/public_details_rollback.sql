-- Run on an initialized project. All test rows and pointer changes stay
-- inside this transaction. No admin session, release or account is created.
begin;
set local lock_timeout='2s';
set local statement_timeout='10s';
do $test$
declare version uuid; item cms.items; sample jsonb; page jsonb; baseline jsonb; next_id uuid;
begin
  if has_table_privilege('anon','cms.site_versions','select') or
     has_table_privilege('authenticated','cms.site_versions','update') or
     has_function_privilege('anon','cms.valid_public_notices(jsonb,text[])','execute')
  then raise exception 'unexpected access'; end if;
  select * into strict item from cms.items where stable_key='site.main';
  if item.draft_id is not null then raise exception 'site already has a pending draft'; end if;
  baseline:=public.vp_website('maintenance',1);
  insert into cms.revisions(item_id,seq,template,based_on_id,created_by,updated_by,editor_name)
    select item.id,(select max(seq)+1 from cms.revisions where item_id=item.id),
      template,id,created_by,updated_by,editor_name from cms.revisions where id=item.live_id returning id into version;
  sample:=(cms.read_revision(item.live_id)#>'{site_versions,0}')||jsonb_build_object(
    'revision_id',version,'legal_name','Example & Test','kvk_number','01234567','vat_id','NL123456789B01',
    'email','public@example.invalid','privacy_email','privacy@example.invalid',
    'terms_url','https://example.org/terms','business_notices','{"scope":["Test","Trial"]}'::jsonb,
    'privacy_notices','{"maintenance":["Test","Test"],"contact_summary":["Formulier","Form"]}'::jsonb);
  insert into cms.site_versions select * from jsonb_populate_recordset(null::cms.site_versions,jsonb_build_array(sample));
  insert into cms.site_languages select (jsonb_populate_record(null::cms.site_languages,
    to_jsonb(l)||jsonb_build_object('revision_id',version))).* from cms.site_languages l where revision_id=item.live_id;
  if public.vp_website('maintenance',1) is distinct from baseline then raise exception 'draft leak'; end if;
  if cms.visitor_revision(version)#>>'{site_versions,0,privacy_notices,contact_summary,1}' is distinct from 'Form'
    then raise exception 'translation lost'; end if;
  begin
    update cms.site_versions set kvk_number='123' where revision_id=version;
    raise exception 'bad KVK number allowed';
  exception when check_violation then null; end;
  begin
    update cms.site_versions set privacy_notices='{"recipient":["leak","leak"]}' where revision_id=version;
    raise exception 'unknown notices allowed';
  exception when check_violation then null; end;
  begin
    update cms.site_versions set privacy_notices='{"logs":[null,"en"]}' where revision_id=version;
    raise exception 'malformed notices allowed';
  exception when check_violation then null; end;
  begin
    update cms.site_versions set terms_url='javascript:test' where revision_id=version;
    raise exception 'unsafe URL allowed';
  exception when check_violation then null; end;
  update cms.revisions set sealed_at=now() where id=version;
  update cms.items set live_id=version where id=item.id;
  page:=public.vp_website('maintenance',1);
  if page#>>'{details,kvk_number}' is distinct from '01234567' or
     page#>>'{details,privacy_notices,maintenance,0}' is distinct from 'Test' or
     page#>>'{details,email}' is distinct from 'public@example.invalid' or
     page#>'{details,privacy_notices}' ? 'contact_summary' or page ?| array['items','delivery','assets','measurementId']
    then raise exception 'maintenance projection failed'; end if;
  insert into cms.revisions(item_id,seq,template,based_on_id,created_by,updated_by,editor_name)
    select item_id,seq+1,template,id,created_by,updated_by,editor_name from cms.revisions where id=version returning id into next_id;
  begin
    insert into cms.site_versions select (jsonb_populate_record(null::cms.site_versions,
      (sample-'privacy_notices')||jsonb_build_object('revision_id',next_id))).*;
    raise exception 'legacy writer allowed';
  exception when raise_exception then if sqlerrm<>'cms.review_changed' then raise; end if; end;
  insert into cms.site_versions select (jsonb_populate_record(null::cms.site_versions,
    sample||jsonb_build_object('revision_id',next_id,'kvk_number',null,'privacy_notices','{}'::jsonb))).*;
end $test$;
select 'public details OK' as result;
rollback;
