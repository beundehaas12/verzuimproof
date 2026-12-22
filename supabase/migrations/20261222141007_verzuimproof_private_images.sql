-- Bucket configuration only. Image bytes always go through the Storage API.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('vp-images','vp-images',false,2097152,array['image/webp']);

create function cms.visible_image(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from cms.assets a join cms.media_uses u on u.asset_id=a.id
    join cms.items i on i.live_id=u.revision_id
    where a.bucket='vp-images' and a.object_path=object_name and a.archived_at is null
  )
$$;
revoke all on function cms.visible_image(text) from public,anon,authenticated,service_role;
grant execute on function cms.visible_image(text) to anon,authenticated;

create policy vp_owner_upload on storage.objects for insert to authenticated
  with check (bucket_id='vp-images' and name ~ '^(stock|uploads)/[a-f0-9-]{36}\.webp$'
     and (select cms.check_admin_session()));
create policy vp_owner_or_published on storage.objects for select to authenticated
  using (bucket_id='vp-images' and ((select cms.check_admin_session()) or cms.visible_image(name)));
create policy vp_published_only on storage.objects for select to anon
  using (bucket_id='vp-images' and cms.visible_image(name));

-- Only register immutable, actually uploaded images. The packaged files remain a local fallback.
create function cms.register_image(asset uuid, w integer,h integer,stock boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m cms.members; obj text; bytes_on_disk bigint; existing cms.assets;
begin
  if cms.check_admin_session() is not true then raise exception 'cms.access_denied' using errcode='42501'; end if;
  m:=cms.require_actor(array['owner']);
  obj:=(case when stock then 'stock/' else 'uploads/' end)||asset::text||'.webp';
  select (metadata->>'size')::bigint into bytes_on_disk from storage.objects
    where bucket_id='vp-images' and name=obj and metadata->>'mimetype'='image/webp';
  if bytes_on_disk is null then raise exception 'cms.upload_missing'; end if;
  select * into existing from cms.assets where id=asset for update;
  if found and existing.bucket='vp-images' and existing.object_path=obj then return true; end if;
  if stock then
    if existing.bucket is distinct from 'bundled' or existing.bytes<>bytes_on_disk then raise exception 'cms.wrong_file'; end if;
    update cms.assets set bucket='vp-images',object_path=obj where id=asset;
  else
    if w not between 1 and 2400 or h not between 1 and 2400 then raise exception 'cms.image_size'; end if;
    insert into cms.assets(id,bucket,object_path,mime_type,bytes,width,height,original_name,created_by)
      values(asset,'vp-images',obj,'image/webp',bytes_on_disk,w,h,'item-'||asset::text||'.webp',m.id);
  end if;
  insert into cms.activity(actor_id,event,asset_id) values(m.id,'image.registered',asset);
  return true;
end $$;
create function public.vp_register_image(asset uuid,w integer,h integer,stock boolean) returns boolean
language sql security invoker set search_path = ''
begin atomic select cms.register_image(asset,w,h,stock); end;
revoke all on function cms.register_image(uuid,integer,integer,boolean),public.vp_register_image(uuid,integer,integer,boolean)
  from public,anon,authenticated,service_role;
grant execute on function cms.register_image(uuid,integer,integer,boolean),public.vp_register_image(uuid,integer,integer,boolean)
  to authenticated;
notify pgrst,'reload schema';
