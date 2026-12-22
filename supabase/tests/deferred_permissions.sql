-- Check the deferred trigger under the PostgREST caller role, after the write.
-- A transient item avoids touching the published site, the Auth session or any existing draft.
begin;
set local statement_timeout='10s';
do $fixture$
declare
  item uuid:=gen_random_uuid();
  rev uuid:=gen_random_uuid();
  owner_id uuid;
begin
  select id into strict owner_id from cms.members where disabled_at is null and role='owner';
  insert into cms.items(id,kind,stable_key,internal_name,draft_id)
    values(item,'topic','topic.test-'||item,'Rollback check',null);
  insert into cms.revisions(id,item_id,seq,template,created_by,updated_by)
    values(rev,item,1,'topic',owner_id,owner_id);
  update cms.items set draft_id=rev where id=item;
  perform set_config('vp_test.item',item::text,true);
end $fixture$;
set local role authenticated;
set constraints all immediate;
reset role;
set constraints all deferred;
update cms.revisions set sealed_at=now() where item_id=current_setting('vp_test.item')::uuid;
update cms.items set live_id=draft_id,draft_id=null where id=current_setting('vp_test.item')::uuid;
set local role authenticated;
set constraints all immediate;
select current_user as checked_as,has_schema_privilege(current_user,'cms','usage') as raw_schema_access,
  has_function_privilege(current_user,'public.vp_cms(text,jsonb)','execute') as editor_endpoint;
rollback;
