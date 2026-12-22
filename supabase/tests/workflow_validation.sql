-- Run inside a single transaction on the imported site. Never supply or imitate a user's JWT.
begin;
set local statement_timeout='15s';
set local role anon;
do $guest$
begin
  if has_schema_privilege('anon','cms','usage') or has_function_privilege('anon','public.vp_cms(text,jsonb)','execute')
     or has_function_privilege('anon','public.vp_register_image(uuid,integer,integer,boolean)','execute')
    then raise exception 'guest has private rights'; end if;
  if public.vp_website('/',1)::text ~ '"(editor_name|internal_name|draft_id|user_id|object_path|created_by)"'
    then raise exception 'private field in website'; end if;
end $guest$;
reset role;
set local role authenticated;
do $denied$
begin
  if public.vp_admin_session() then raise exception 'session without owner accepted'; end if;
  begin
    perform public.vp_cms('read','{}');
    raise exception 'invalid session succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.vp_cms('commit','{"ids":[],"changes":[]}');
    raise exception 'invalid session could write';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.vp_register_image(gen_random_uuid(),1,1,false);
    raise exception 'invalid image write succeeded';
  exception when insufficient_privilege then null;
  end;
end $denied$;
reset role;
do $exercise$
declare
  i cms.items; version uuid; baseline jsonb; q text; r cms.revisions; selected uuid; owner_id uuid;
begin
  select id into strict owner_id from cms.members where disabled_at is null and role='owner';
  select * into strict i from cms.items where stable_key='article.wia-aanvraag';
  if i.draft_id is not null or exists(select from cms.releases where state='pending') then
    raise exception 'run before editing this article or scheduling';
  end if;
  baseline:=public.vp_website('/kennisbank/wia-aanvraag/',1);
  select * into strict r from cms.revisions where id=i.live_id;
  insert into cms.revisions(item_id,seq,template,based_on_id,created_by,updated_by,editor_name)
    select i.id,max(seq)+1,r.template,r.id,owner_id,owner_id,r.editor_name from cms.revisions where item_id=i.id
    returning id into version;
  foreach q in array array['translations','documents','document_locales','media_uses','media_texts',
        'blocks','block_texts','sources','source_texts'] loop
    execute format('insert into cms.%I select (jsonb_populate_record(null::cms.%I, to_jsonb(x) ||
      jsonb_build_object(''revision_id'',$1))).* from cms.%I x where revision_id=$2',q,q,q) using version,r.id;
  end loop;
  update cms.translations set copy=jsonb_set(copy,'{title}','"Unpublished integration check"') where revision_id=version;
  update cms.document_locales set path=replace(path,'wia-aanvraag','controle-wia') where revision_id=version;
  update cms.items set draft_id=version,lock_version=lock_version+1 where id=i.id;
  if position('Unpublished integration check' in cms.editor_workspace()::text)=0
     or position('Unpublished integration check' in public.vp_website('/kennisbank/wia-aanvraag/',1)::text)>0
     or (public.vp_website('/kennisbank/controle-wia/',1)->>'status')<>'404'
     then raise exception 'draft isolation failed'; end if;
  if cms.item_selection(jsonb_build_array(i.id))#>>'{0,revision_id}' is distinct from version::text
    then raise exception 'revision not selected for publication'; end if;
  update cms.revisions set sealed_at=now() where id=version;
  update cms.items set draft_id=null where id=i.id;
  insert into cms.releases(request_key,state,requested_by,base_order)
    values(gen_random_uuid(),'pending',owner_id,cms.live_order()) returning id into selected;
  insert into cms.release_changes(release_id,item_id,previous_id,next_id) values(selected,i.id,i.live_id,version);
  perform cms.activate_release(selected,null);
  if (public.vp_website('/kennisbank/wia-aanvraag/',1)->>'path') is distinct from '/kennisbank/controle-wia/'
    or (public.vp_website('/en/knowledge-base/wia-aanvraag/',1)->>'status')<>'301'
    or position('Unpublished integration check' in public.vp_website('/kennisbank/controle-wia/',1)::text)=0
    then raise exception 'new edition or alias is incorrect'; end if;
end $exercise$;
set local role authenticated;
set constraints all immediate;
reset role;
select cms.live_order() as test_edition, public.vp_website('/kennisbank/wia-aanvraag/',1) as old_address,
  public.vp_website('/en/knowledge-base/wia-aanvraag/',1) as english_address;
rollback;
