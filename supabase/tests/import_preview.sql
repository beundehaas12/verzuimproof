-- Inject the output of scripts/check-import.mjs only into an empty staging content schema.
-- This test exercises the real relations and validation rules. It never writes Auth or Storage.
begin;
set local statement_timeout='30s';
set local timezone='Europe/Amsterdam';
do $preflight$
declare
  input jsonb := /*CONVERSION*/ null;
  actor uuid; doc jsonb; details jsonb; media jsonb; plan jsonb; rev uuid; q text; rows_json jsonb;
  release uuid;
begin
  if input is null or exists(select from cms.items) or exists(select from cms.releases) then
    raise exception 'preflight.empty_schema_and_input_required';
  end if;
  insert into cms.members(display_name,role,disabled_at) values('Importcontrole','owner',now()) returning id into actor;
  insert into cms.releases(request_key,state,requested_by,base_order) values(gen_random_uuid(),'pending',actor,0)
    returning id into release;
  for media in select value from jsonb_array_elements(input->'media') loop
    insert into cms.assets(id,bucket,object_path,mime_type,bytes,width,height,original_name,created_by)
      values((media->>'id')::uuid,'test',media->>'name','image/webp',(media->>'bytes')::bigint,
        (media->>'width')::int,(media->>'height')::int,media->>'name',actor);
  end loop;
  for doc in select value from jsonb_array_elements(input->'records') loop
    details:=doc->'data';
    insert into cms.items(id,kind,stable_key,internal_name)
      values((doc->>'id')::uuid,details->>'kind',details->>'stable_key',details->>'internal_name');
    for plan in select value from jsonb_array_elements(details->'plans') loop
      insert into cms.plans(id,service_id,stable_key) values((plan->>'id')::uuid,(doc->>'id')::uuid,plan->>'stable_key');
    end loop;
  end loop;
  for doc in select value from jsonb_array_elements(input->'records') loop
    details:=doc->'data';
    insert into cms.revisions(item_id,seq,template,show_phone,created_by,updated_by,editor_name)
      values((doc->>'id')::uuid,1,details->>'template',(details->>'show_phone')::boolean,actor,actor,details->>'internal_name') returning id into rev;
    foreach q in array array['translations','site_versions','site_languages','documents','document_locales',
        'media_uses','media_texts','service_versions','plan_versions','plan_texts','blocks','block_texts',
        'sources','source_texts','actions','cta_versions','menu_entries','menu_texts'] loop
      if not details ? q then continue; end if;
      select jsonb_agg(x || jsonb_build_object('revision_id',rev)
        || case when q in ('service_versions','plan_versions') then jsonb_build_object('service_id',doc->>'id')
              else '{}'::jsonb end) into rows_json from jsonb_array_elements(details->q) x;
      if rows_json is not null then
        execute format('insert into cms.%I select * from jsonb_populate_recordset(null::cms.%I,$1)',q,q) using rows_json;
      end if;
    end loop;
    if coalesce((doc->>'draft')::boolean,false) then
      update cms.items set draft_id=rev,intent='keep' where id=(doc->>'id')::uuid;
    else
      update cms.revisions set sealed_at=clock_timestamp() where id=rev;
      insert into cms.release_changes(release_id,item_id,next_id) values(release,(doc->>'id')::uuid,rev);
    end if;
  end loop;
  perform cms.stage_release(release);
  set constraints all immediate;
end $preflight$;
select (select count(*) from cms.items) as items, (select count(*) from cms.assets) as assets,
       (select count(*) from cms.routes) as paths, (select count(*) from cms.plan_versions) as plans,
       (select count(*) from cms.blocks where kind='cta') as placements,
       (select count(*) from cms.blocks where zone='body') as body_blocks,
       (select count(*) from cms.article_cards('nl')) as nl, (select count(*) from cms.article_cards('en')) as en,
       (select array_agg(path) from cms.article_cards('nl',null,null,3)) as latest;
rollback;
