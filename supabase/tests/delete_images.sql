-- Read-only checks. Never delete or modify storage.objects with SQL.
begin;
do $test$
begin
  if has_function_privilege('authenticated','cms.queue_image_delete(uuid)','execute')
    or has_function_privilege('anon','cms.can_delete_image(text)','execute')
    or not has_function_privilege('authenticated','cms.can_delete_image(text)','execute')
    or not has_table_privilege('authenticated','storage.objects','delete')
    then raise exception 'Unexpected delete privileges'; end if;
  if exists(select from cms.assets a where a.delete_requested_at is not null
      and (a.archived_at is null or a.bucket<>'vp-images' or a.object_path<>'uploads/'||a.id::text||'.webp'
           or cms.image_in_use(a.id))) then raise exception 'Unsafe removal queue'; end if;
  if exists(select from cms.assets a join cms.media_uses m on m.asset_id=a.id
      join cms.items i on m.revision_id in (i.draft_id,i.live_id) where not cms.image_in_use(a.id))
    then raise exception 'Missing reference protection'; end if;
  if exists(select from cms.assets where cms.can_delete_image(object_path))
    then raise exception 'An owner session is required'; end if;
  if not exists(select from pg_policies where schemaname='storage' and tablename='objects'
      and policyname='vp_owner_delete_confirmed_upload' and cmd='DELETE' and roles='{authenticated}')
    then raise exception 'Missing storage policy'; end if;
end $test$;
set local role authenticated;
do $test$
begin
  perform public.vp_cms('delete_image',jsonb_build_object('id',gen_random_uuid()));
  raise exception 'Missing session accepted';
exception when insufficient_privilege then
  if sqlerrm <> 'cms.access_denied' then raise; end if;
end $test$;
select true as checks_passed;
rollback;
