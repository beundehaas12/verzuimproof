-- One publication lock per site. Only the server can call the entry points granted below.
create function cms.live_order() returns bigint
language sql stable set search_path = '' as $$
  select coalesce(max(applied_order),0) from cms.releases
$$;

create function cms.stage_release(rid uuid) returns void
language plpgsql set search_path = '' as $$
declare bad text; site uuid;
begin
  perform i.id from cms.items i join cms.release_changes c on c.item_id=i.id
    where c.release_id=rid order by i.id for update of i;
  if exists (select from cms.items i join cms.release_changes c on c.item_id=i.id
      where c.release_id=rid and (i.live_id is distinct from c.previous_id or i.archived_at is not null))
    then raise exception 'cms.live_changed'; end if;

  update cms.items i set live_id=c.next_id,lock_version=i.lock_version+1,updated_at=clock_timestamp()
    from cms.release_changes c where c.release_id=rid and c.item_id=i.id;
  perform cms.validate_live();
  select live_id into strict site from cms.items where kind='site' and live_id is not null;

  -- Old paths are retained for the same document. Aliases never point to other aliases.
  update cms.routes p set mode='gone',changed_in=rid
    where p.mode<>'gone' and not exists (select from cms.items i
       join cms.site_languages l on l.revision_id=site and l.locale=p.locale
       where i.id=p.item_id and i.live_id is not null);
  update cms.routes p set mode='alias',changed_in=rid
    from cms.items i join cms.document_locales d on d.revision_id=i.live_id
    join cms.site_languages l on l.revision_id=site and l.locale=d.locale
    where p.item_id=i.id and p.locale=d.locale and p.path<>d.path and p.mode<>'alias';
  select d.path into bad from cms.items i join cms.document_locales d on d.revision_id=i.live_id
    join cms.site_languages l on l.revision_id=site and l.locale=d.locale
    join cms.routes p on p.path=d.path
    where p.item_id<>i.id or p.locale<>d.locale limit 1;
  if found then raise exception 'cms.path_reserved %',bad; end if;
  insert into cms.routes as p(path,item_id,locale,mode,changed_in)
    select d.path,i.id,d.locale,'canonical',rid from cms.items i join cms.document_locales d on i.live_id=d.revision_id
    join cms.site_languages l on l.revision_id=site and l.locale=d.locale
    on conflict(path) do update set mode='canonical',changed_in=excluded.changed_in
    where p.mode<>'canonical';
end $$;

create function cms.activate_release(rid uuid, actor_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform cms.stage_release(rid);
  update cms.releases set state='applied',applied_at=clock_timestamp(),applied_by=actor_id,
    applied_order=cms.live_order()+1 where id=rid and state='pending';
  if not found then raise exception 'cms.invalid_release_state'; end if;
  insert into cms.activity(actor_id,event,release_id) values(actor_id,'release.applied',rid);
end $$;

-- Selection: [{item_id,revision_id,lock_version}, ...]. Explicit null revision_id means take offline.
create function cms.publish(request_id uuid, base bigint, selection jsonb, due timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m cms.members; prior cms.releases; rid uuid; entry jsonb; i cms.items; chosen uuid;
begin
  perform pg_advisory_xact_lock(834221,2);
  m:=cms.require_actor(array['owner','admin']);
  if jsonb_typeof(selection) is distinct from 'array' or jsonb_array_length(selection)=0 or exists (
      select from jsonb_array_elements(selection) x
      where jsonb_typeof(x)<>'object' or not x ?& array['item_id','revision_id','lock_version']
        or x->>'item_id' is null or x->>'lock_version' is null
  ) or (select count(distinct (x->>'item_id')::uuid) from jsonb_array_elements(selection) x)<>jsonb_array_length(selection)
    then raise exception 'cms.invalid_selection'; end if;
  select * into prior from cms.releases where request_key=request_id;
  if found then
    if prior.requested_by<>m.id or prior.scheduled_at is distinct from due or prior.base_order is distinct from base
       or (select count(*) from cms.release_changes where release_id=prior.id)<>jsonb_array_length(selection)
       or exists (select from jsonb_array_elements(selection) x
          where not exists (select from cms.release_changes c where c.release_id=prior.id
            and c.item_id=(x->>'item_id')::uuid and c.next_id is not distinct from (x->>'revision_id')::uuid))
    then raise exception 'cms.request_key_reused'; end if;
    return prior.id;
  end if;
  if base is distinct from cms.live_order() then raise exception 'cms.review_changed'; end if;
  if due is not null and due<=clock_timestamp() then raise exception 'cms.future_required'; end if;
  insert into cms.releases(request_key,state,requested_by,scheduled_at,base_order)
    values(request_id,'pending',m.id,due,base) returning id into rid;
  for entry in select value from jsonb_array_elements(selection) order by (value->>'item_id')::uuid loop
    select * into strict i from cms.items where id=(entry->>'item_id')::uuid and archived_at is null for update;
    chosen:=(entry->>'revision_id')::uuid;
    if i.lock_version is distinct from (entry->>'lock_version')::bigint or
       (chosen is not null and chosen is distinct from i.draft_id) or (chosen is null and i.live_id is null)
      then raise exception 'cms.version_conflict %',i.stable_key; end if;
    if exists (select from cms.release_changes c join cms.releases r on r.id=c.release_id
               where c.item_id=i.id and r.state='pending') then raise exception 'cms.scheduled %',i.stable_key; end if;
    insert into cms.release_changes(release_id,item_id,previous_id,next_id) values(rid,i.id,i.live_id,chosen);
    if chosen is not null then
      update cms.revisions set sealed_at=clock_timestamp() where id=chosen and sealed_at is null;
      if not found then raise exception 'cms.not_a_draft'; end if;
      update cms.items set draft_id=null, lock_version=lock_version+case when due is null then 0 else 1 end,
        updated_at=clock_timestamp() where id=i.id;
    end if;
  end loop;
  if due is null then
    perform cms.activate_release(rid,m.id);
  else
    -- Exercise the same constraints now, rolling back just the staged pointers and routes.
    begin
      perform cms.stage_release(rid);
      raise sqlstate 'VP001';
    exception when sqlstate 'VP001' then null;
    end;
    insert into cms.activity(actor_id,event,release_id) values(m.id,'release.scheduled',rid);
  end if;
  return rid;
end $$;

create function cms.cancel_release(rid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m cms.members:=cms.require_actor(array['owner','admin']);
begin
  perform pg_advisory_xact_lock(834221,2);
  update cms.releases set state='cancelled' where id=rid and state='pending';
  if not found then raise exception 'cms.not_pending'; end if;
  insert into cms.activity(actor_id,event,release_id) values(m.id,'release.cancelled',rid);
end $$;

-- One due task per invocation. A later draft is never substituted for the scheduled snapshot.
create function cms.run_due() returns uuid
language plpgsql security definer set search_path = '' as $$
declare job cms.releases; code text;
begin
  perform pg_advisory_xact_lock(834221,2);
  select * into job from cms.releases where state='pending' and scheduled_at<=clock_timestamp()
    order by scheduled_at,id limit 1 for update;
  if not found then return null; end if;
  begin
    if not exists (select from cms.members where id=job.requested_by and disabled_at is null
                   and role in ('owner','admin')) then raise exception 'cms.access_denied'; end if;
    if exists (
      with dependencies as (
        select b.ref_item_id as target from cms.release_changes x join cms.blocks b on b.revision_id=x.next_id
          where x.release_id=job.id and b.visible
        union select a.target_id from cms.release_changes x join cms.actions a on a.revision_id=x.next_id where x.release_id=job.id
        union select d.category_id from cms.release_changes x join cms.documents d on d.revision_id=x.next_id where x.release_id=job.id
        union select id from cms.items where kind='site'
      )
      select from dependencies d join cms.release_changes c on c.item_id=d.target
        join cms.releases r on r.id=c.release_id where r.applied_order>job.base_order
    ) then raise exception 'cms.target_changed'; end if;
    perform cms.activate_release(job.id,null);
  exception when others then
    code:=case when sqlerrm like 'cms.%' then split_part(sqlerrm,' ',1) else sqlstate end;
    update cms.releases set state='failed',failure_code=code where id=job.id;
    insert into cms.activity(event,release_id) values('release.failed',job.id);
  end;
  return job.id;
end $$;

-- Restricted read projection, with neither private asset paths nor draft versions.
create function cms.resolve_path(requested text)
returns table (status integer,canonical text,document_id uuid,language_code text)
language sql stable security definer set search_path = '' as $$
  select case when p.mode='canonical' then 200 when p.mode='gone' then 410
              when p.mode='alias' and active.path is not null then 301 else 404 end,
         active.path,active.item_id,active.locale
    from (select requested as path) q left join cms.routes p on p.path=q.path
    left join cms.routes active on active.item_id=p.item_id and active.locale=p.locale
         and active.mode='canonical' and p.mode<>'gone'
$$;

create function cms.article_cards(lang text, before_time timestamptz default null,
    after_key text default null, page_size int default 9)
returns table (path text, title text, accent text, summary text, category text, published date,
               sort_time timestamptz, cursor_key text, image_id uuid, alt text)
language sql stable security definer set search_path = '' as $$
  select p.path,t.copy->>'title',t.copy->>'accent',t.copy->>'summary',ct.copy->>'title',
         d.article_date,d.sort_time,i.stable_key,u.asset_id,coalesce(mt.alt,'')
    from cms.items i join cms.documents d on d.revision_id=i.live_id
    join cms.routes p on p.item_id=i.id and p.locale=lang and p.mode='canonical'
    join cms.translations t on t.revision_id=i.live_id and t.locale=lang
    join cms.items cat on cat.id=d.category_id
    join cms.translations ct on ct.revision_id=cat.live_id and ct.locale=lang
    join cms.media_uses u on u.revision_id=i.live_id and u.slot='card'
    left join cms.media_texts mt on mt.revision_id=i.live_id and mt.slot=u.slot and mt.locale=lang
    where i.kind='article' and (before_time is null or d.sort_time<before_time
        or (d.sort_time=before_time and i.stable_key>after_key))
    order by d.sort_time desc,i.stable_key limit greatest(1,least(page_size,50))
$$;
revoke all on all functions in schema cms from public, anon, authenticated, service_role;
grant execute on function cms.publish(uuid,bigint,jsonb,timestamptz), cms.cancel_release(uuid),
  cms.live_order() to vp_cms;
grant execute on function cms.run_due() to vp_worker;
grant execute on function cms.resolve_path(text),cms.article_cards(text,timestamptz,text,integer) to vp_site;
