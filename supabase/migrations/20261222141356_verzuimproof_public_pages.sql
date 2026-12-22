-- Live-only data. No user identity, draft/review state, internal labels, object paths or edit history.
-- Page the knowledge base before joining translations, blocks and media.
create index if not exists document_cards_order on cms.documents(sort_time desc,revision_id)
  where sort_time is not null;
create index if not exists article_live_kind on cms.items(kind,live_id) where live_id is not null;
create index if not exists page_slug on cms.document_locales ((split_part(rtrim(path,'/'),'/',-1)),locale)
  where path is not null;

create function cms.visitor_revision(rev uuid) returns jsonb
language sql stable set search_path = '' as $$
  select (cms.read_revision(rev)-'internal_name'-'blocks'-'block_texts') || jsonb_strip_nulls(jsonb_build_object(
    'blocks',(select jsonb_agg(to_jsonb(b)-'revision_id')
       from cms.blocks b where b.revision_id=rev and (b.visible or b.zone in ('sections','cards'))),
    'block_texts',(select jsonb_agg(to_jsonb(t)-'revision_id') from cms.block_texts t
       join cms.blocks b using (revision_id,block_id) where t.revision_id=rev and b.visible)
  ))
$$;
revoke all on function cms.visitor_revision(uuid) from public,anon,authenticated,service_role;

create function cms.website(requested text, number integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  route record; site uuid; listing uuid; lang text; dest text; requested_doc uuid; current_slug text;
  chosen uuid[]; selected uuid[]; total integer; result jsonb; page_no integer:=coalesce(number,1);
begin
  if requested is null or length(requested)>400 or page_no not between 1 and 100000 then return '{"status":404}'; end if;
  select live_id into strict site from cms.items where kind='site' and live_id is not null;
  select library_id into strict listing from cms.site_versions where revision_id=site;
  if requested='sitemap' then
    return jsonb_build_object('paths',(select jsonb_agg(p.path order by p.path) from cms.routes p
      join cms.items i on i.id=p.item_id join cms.documents d on d.revision_id=i.live_id
      where p.mode='canonical' and d.indexable),'status',200);
  end if;
  if requested ~ '^/(en/)?legacy/[a-z0-9-]+/$' then
    lang:=case when requested like '/en/%' then 'en' else 'nl' end;
    current_slug:=split_part(rtrim(requested,'/'),'/',-1);
    select p.path into dest from cms.routes p where p.locale=lang
      and p.path in (case lang when 'en' then '/en/knowledge-base/' else '/kennisbank/' end||current_slug||'/',
         case lang when 'en' then '/en/' else '/' end||current_slug||'/')
      order by (p.mode='canonical') desc,length(p.path) desc limit 1;
    if dest is null then return '{"status":404}'; end if;
  else dest:=requested; end if;
  select * into route from cms.resolve_path(dest);
  if route.status<>200 or requested<>dest then
    return jsonb_build_object('status',case when route.status=200 then 301 else route.status end,'path',route.canonical);
  end if;
  lang:=route.language_code;
  requested_doc:=route.document_id;
  if requested_doc<>listing and page_no<>1 then return '{"status":404}'; end if;
  select count(*) into total from cms.items where kind='article' and live_id is not null;
  if requested_doc=listing and page_no>greatest(1,(total+8)/9) then return '{"status":404}'; end if;
  if requested_doc=listing or dest in ('/','/en/') then
    select array_agg(id) into chosen from (
      select i.id from cms.documents d join cms.items i on i.live_id=d.revision_id
      where i.kind='article' and d.sort_time is not null
      order by d.sort_time desc,d.revision_id offset (page_no-1)*9
      limit case when requested_doc=listing then 9 else 4 end
    ) a;
  else
    select array_agg(id) into chosen from (
      select i.id from cms.documents d join cms.items i on i.live_id=d.revision_id
      join cms.items original on original.id=requested_doc join cms.documents active on active.revision_id=original.live_id
      where i.kind='article' and d.sort_time is not null and original.kind='article'
      order by (i.id=requested_doc) desc,
        (d.sort_time<active.sort_time or (d.sort_time=active.sort_time and d.revision_id>active.revision_id)) desc,
        d.sort_time desc,d.revision_id limit 2
    ) a;
    current_slug:=split_part(rtrim(dest,'/'),'/',-1);
  end if;
  -- Keep footer pages and targets of visible buttons available without loading the complete article archive.
  select array_agg(id) into selected from cms.items i where live_id is not null and (
    i.kind in ('menu','interface','section','site','service','topic','faq')
    or i.id=any(chosen) or i.id=requested_doc or (i.kind='page' and exists(
       select from cms.documents d where d.revision_id=i.live_id and (d.show_in_footer or i.stable_key in ('page.home','page.library'))))
  );
  with active as materialized (select i.* from cms.items i where i.id=any(selected)),
  buttons as materialized (select distinct c.id,c.live_id from active i join cms.blocks b on b.revision_id=i.live_id
    join cms.items c on c.id=b.ref_item_id where b.visible and b.kind='cta' and c.live_id is not null),
  targets as (select a.target_id from buttons b join cms.actions a on a.revision_id=b.live_id where a.kind='document'),
  show_ids as (select unnest(selected) id union select id from buttons union select target_id from targets),
  all_ids as (select id from show_ids union select d.category_id from show_ids a join cms.items i on i.id=a.id
    join cms.documents d on d.revision_id=i.live_id where d.category_id is not null),
  visible as materialized (select i.* from all_ids a join cms.items i on i.id=a.id where i.live_id is not null)
  select jsonb_build_object('status',200,'path',dest,'language',lang,'slug',current_slug,
    'library',requested_doc=listing,'number',page_no,'total',total,'edition',cms.live_order(),
    'order',coalesce(to_jsonb(chosen),'[]'::jsonb),
    'assets',(select jsonb_agg(jsonb_build_object('id',a.id,'name',a.original_name,'custom',a.object_path like 'uploads/%'))
      from cms.assets a where a.archived_at is null and exists
        (select from visible v join cms.media_uses u on u.revision_id=v.live_id where u.asset_id=a.id)),
    'items',(select jsonb_agg(jsonb_build_object('id',i.id,'key',i.stable_key,'live',
       cms.visitor_revision(i.live_id))) from visible i)
  ) into result;
  return result;
end $$;

create function public.vp_website(requested text,number integer default 1) returns jsonb
language sql stable security invoker set search_path = ''
begin atomic select cms.website(requested,number); end;
revoke all on function cms.website(text,integer),public.vp_website(text,integer) from public,anon,authenticated,service_role;
grant execute on function cms.website(text,integer),public.vp_website(text,integer) to anon,authenticated;
notify pgrst,'reload schema';
