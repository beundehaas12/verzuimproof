-- Run as migration owner on an empty test project. The fake Auth FK is deferred, never committed.
begin;
set local statement_timeout = '15s';
set constraints cms.members_user_id_fkey deferred;
do $test$
declare
  uid uuid:=gen_random_uuid(); owner_id uuid; image_id uuid;
  home jsonb; library jsonb; site jsonb; category jsonb; service jsonb; cta jsonb; article jsonb;
  payload jsonb; article_data jsonb; service_data jsonb; workflow jsonb; selected jsonb;
  action_id uuid:=gen_random_uuid(); plan_id uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid();
  release_id uuid; scheduled_id uuid; pending jsonb; later jsonb; v int; original uuid;
  translations jsonb:='[{"locale":"nl","state":"ready","copy":{}},{"locale":"en","state":"ready","copy":{}}]';
  plain_doc jsonb:='[{"indexable":true,"show_in_footer":false}]';
begin
  if exists(select from cms.members) or exists(select from cms.items) then raise exception 'test.empty_project_only'; end if;
  if exists (select from pg_class where relnamespace='cms'::regnamespace and relkind='r' and
        (not relrowsecurity or has_table_privilege('authenticated',oid,'SELECT')
          or has_table_privilege('anon',oid,'SELECT') or has_table_privilege('vp_site',oid,'SELECT')
          or has_table_privilege('vp_cms',oid,'UPDATE'))) then raise exception 'test.acl'; end if;
  if to_regprocedure('cms.manage_member(uuid,text,text,boolean)') is not null then raise exception 'test.extra_accounts'; end if;
  insert into cms.members(user_id,display_name,role) values(uid,'Fixture','owner') returning id into owner_id;
  begin
    insert into cms.members(user_id,display_name,role) values(gen_random_uuid(),'Extra','owner');
    raise exception 'test.second_admin';
  exception when unique_violation then null; end;
  begin
    insert into cms.members(user_id,display_name,role) values(gen_random_uuid(),'Other','editor');
    raise exception 'test.editor';
  exception when check_violation then null; end;
  insert into cms.assets(bucket,object_path,mime_type,bytes,width,height,original_name,created_by)
     values('fixture','test.webp','image/webp',10,1,1,'test.webp',owner_id) returning id into image_id;

  set local role vp_cms;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid())::text,true);
  if exists(select from cms.assets) then raise exception 'test.foreign_read'; end if;
  begin
    perform cms.save_draft(null,0,'{}');
    raise exception 'test.foreign_write';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',uid)::text,true);
  if not exists(select from cms.assets) then raise exception 'test.owner_read'; end if;

  home:=cms.save_draft(null,0,jsonb_build_object('kind','page','template','home','internal_name','Home',
    'documents',plain_doc,'translations',translations,
    'document_locales','[{"locale":"nl","path":"/"},{"locale":"en","path":"/en/"}]'::jsonb));
  payload:='{"title":"Kennisbank","intro":"Intro","more_label":"Meer","read_label":"Lees","next_label":"Volgende","back_label":"Terug","sources_label":"Bronnen"}';
  library:=cms.save_draft(null,0,jsonb_build_object('kind','page','template','library','internal_name','Kennisbank',
    'documents',plain_doc,'translations',jsonb_set(jsonb_set(translations,'{0,copy}',payload),'{1,copy}',payload),
    'document_locales','[{"locale":"nl","path":"/kennisbank/"},{"locale":"en","path":"/en/knowledge-base/"}]'::jsonb));
  site:=cms.save_draft(null,0,jsonb_build_object('kind','site','template','site.main','internal_name','Site',
    'site_versions',jsonb_build_array(jsonb_build_object('brand_name','Verzuimproof','home_id',home->>'item_id',
      'library_id',library->>'item_id','timezone','Europe/Amsterdam','phone_e164','+31858008533','phone_display','085-8008533')),
    'site_languages','[{"locale":"nl","is_default":true,"position":1},{"locale":"en","is_default":false,"position":2}]'::jsonb));
  category:=cms.save_draft(null,0,'{"kind":"category","template":"category","internal_name":"WIA",
    "translations":[{"locale":"nl","state":"ready","copy":{"title":"WIA"}},{"locale":"en","state":"ready","copy":{"title":"WIA"}}]}');
  payload:='{"name":"Dossier Check","description":"Test","section_label":"Diensten","note":"Test","points":["WIA"]}';
  service_data:=jsonb_build_object('kind','service','template','comparison','internal_name','Dossier Check',
    'translations',jsonb_set(jsonb_set(translations,'{0,copy}',payload),'{1,copy}',payload),
    'service_versions','[{"mode":"comparison","icon_key":"check","theme_key":"mint","show_card":true,"show_in_menu":true,"show_phone":true}]'::jsonb,
    'plans',jsonb_build_array(jsonb_build_object('id',plan_id,'stable_key','wia')),
    'plan_versions',jsonb_build_array(jsonb_build_object('plan_id',plan_id,'position',1,'price_cents',44900,'unit','file','vat','excluded','visible',true)),
    'plan_texts',jsonb_build_array(jsonb_build_object('plan_id',plan_id,'locale','nl','title','WIA','points','[]'::jsonb),
                                  jsonb_build_object('plan_id',plan_id,'locale','en','title','WIA','points','[]'::jsonb)));
  service:=cms.save_draft(null,0,service_data);
  cta:=cms.save_draft(null,0,jsonb_build_object('kind','cta','template','button','internal_name','WIA',
    'translations','[{"locale":"nl","state":"ready","copy":{"label":"Bekijk WIA"}},{"locale":"en","state":"ready","copy":{"label":"See WIA"}}]'::jsonb,
    'actions',jsonb_build_array(jsonb_build_object('action_id',action_id,'kind','plan','target_id',service->>'item_id','plan_id',plan_id)),
    'cta_versions',jsonb_build_array(jsonb_build_object('action_id',action_id,'style','button','show_phone',false))));
  article_data:=jsonb_build_object('kind','article','template','article','internal_name','WIA',
    'translations','[{"locale":"nl","state":"ready","copy":{"title":"WIA","summary":"Aanvraag"}},{"locale":"en","state":"ready","copy":{"title":"WIA","summary":"Application"}}]'::jsonb,
    'documents',jsonb_build_array(jsonb_build_object('category_id',category->>'item_id','sort_time',now(),'article_date',current_date,'show_in_footer',false,'indexable',true)),
    'document_locales','[{"locale":"nl","path":"/kennisbank/wia/"},{"locale":"en","path":"/en/knowledge-base/wia/"}]'::jsonb,
    'blocks',jsonb_build_array(jsonb_build_object('block_id',gen_random_uuid(),'kind','cta','zone','body','position',2,'ref_item_id',cta->>'item_id','visible',true),
                               jsonb_build_object('block_id',gen_random_uuid(),'kind','paragraph','zone','body','position',1,'visible',true)),
    'media_uses',jsonb_build_array(jsonb_build_object('asset_id',image_id,'slot','card','decorative',true)));
  article_data:=article_data||jsonb_build_object('block_texts',jsonb_build_array(
    jsonb_build_object('block_id',article_data#>>'{blocks,1,block_id}','locale','nl','body','Tekst'),
    jsonb_build_object('block_id',article_data#>>'{blocks,1,block_id}','locale','en','body','Text')));
  article:=cms.save_draft(null,0,article_data#-'{block_texts,1}');
  workflow:=jsonb_build_array(home,library,site,category,service,cta);
  begin
    perform cms.publish(request_id,0,workflow||jsonb_build_array(article));
    raise exception 'test.missing_translation';
  exception when raise_exception then if sqlerrm not like 'cms.block_invalid%' then raise; end if; end;
  if exists (select from cms.items where live_id is not null) then raise exception 'test.partial_publish'; end if;
  article:=cms.save_draft((article->>'item_id')::uuid,1,article_data);
  begin
    perform cms.save_draft((article->>'item_id')::uuid,1,article_data);
    raise exception 'test.conflict';
  exception when raise_exception then if sqlerrm not like 'cms.version_conflict%' then raise; end if; end;
  selected:=workflow||jsonb_build_array(article);
  release_id:=cms.publish(request_id,0,selected);
  if cms.publish(request_id,0,selected)<>release_id or cms.live_order()<>1 then raise exception 'test.retry'; end if;
  original:=(article->>'revision_id')::uuid;
  reset role;
  begin
    update cms.block_texts set body='unexpected' where revision_id=original;
    raise exception 'test.mutable_live';
  exception when raise_exception then if sqlerrm not like 'cms.sealed%' then raise; end if; end;
  set local role vp_cms;
  begin
    perform cms.publish(gen_random_uuid(),1,jsonb_build_array(jsonb_build_object('item_id',service->>'item_id',
      'lock_version',2,'revision_id',null)));
    raise exception 'test.dangling_package';
  exception when raise_exception then if sqlerrm not like 'cms.action_invalid%' then raise; end if; end;

  -- Keep the service, replace only the WIA package. The live article still needs it.
  payload:=replace(service_data::text,plan_id::text,gen_random_uuid()::text)::jsonb;
  payload:=jsonb_set(payload,'{plans,0,stable_key}','"new-plan"');
  payload:=cms.save_draft((service->>'item_id')::uuid,2,payload);
  begin
    perform cms.publish(gen_random_uuid(),1,jsonb_build_array(payload));
    raise exception 'test.removed_package';
  exception when raise_exception then if sqlerrm not like 'cms.action_invalid%' then raise; end if; end;
  perform cms.discard_draft((service->>'item_id')::uuid,3);
  if not exists(select from cms.items where id=(service->>'item_id')::uuid
          and draft_id is null and live_id=(service->>'revision_id')::uuid) then raise exception 'test.discard'; end if;

  article_data:=jsonb_set(article_data,'{document_locales,0,path}','"/kennisbank/wia-2/"');
  pending:=cms.save_draft((article->>'item_id')::uuid,3,article_data);
  scheduled_id:=cms.publish(gen_random_uuid(),1,jsonb_build_array(pending),clock_timestamp()+interval '1 hour');
  if (select live_id from cms.items where id=(article->>'item_id')::uuid)<>original then raise exception 'test.early_publish'; end if;
  later:=cms.save_draft((article->>'item_id')::uuid,5,jsonb_set(article_data,'{translations,0,copy,title}','"Later"'));
  reset role;
  update cms.releases set scheduled_at=now()-interval '1 minute' where id=scheduled_id;
  set local role vp_worker;
  if cms.run_due() is distinct from scheduled_id then raise exception 'test.job'; end if;
  if cms.run_due() is not null then raise exception 'test.duplicate_job'; end if;
  set local role vp_cms;
  if cms.live_order()<>2 or not exists(select from cms.items where live_id=(pending->>'revision_id')::uuid
      and draft_id=(later->>'revision_id')::uuid) then raise exception 'test.scheduled_version'; end if;
  set local role vp_site;
  if not exists (select from cms.resolve_path('/kennisbank/wia/') where status=301 and canonical='/kennisbank/wia-2/')
     or not exists (select from cms.resolve_path('/en/knowledge-base/wia/') where status=200)
     or not exists (select from cms.article_cards('nl') where title='WIA' and path='/kennisbank/wia-2/')
     or exists (select from cms.article_cards('fr')) then raise exception 'test.projection'; end if;
  reset role;
  begin
    update cms.items set live_id=original where id=(home->>'item_id')::uuid;
    raise exception 'test.cross_item_pointer';
  exception when foreign_key_violation then null; end;
  update cms.members set disabled_at=now() where id=owner_id;
  set local role vp_cms;
  if exists(select from cms.items) then raise exception 'test.disabled_read'; end if;
  begin
    perform cms.publish(gen_random_uuid(),2,jsonb_build_array(later));
    raise exception 'test.disabled_publish';
  exception when insufficient_privilege then null; end;
  reset role;
  set constraints cms.check_item_pointer, cms.check_revision_pointer immediate;
end
$test$;
select 'OK' as result, (select count(*) from cms.releases where state='applied') as releases,
       (select count(*) from cms.items where live_id is not null) as live,
       (select count(*) from cms.items where draft_id is not null) as drafts;
rollback;
