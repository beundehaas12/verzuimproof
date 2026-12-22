-- Publication checks run after staging the requested live pointers inside the transaction.
-- No request can see those changes unless every check and the route update succeed.
create function cms.valid_copy(t text, c jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare fields text; k text; v jsonb; names text[]; required text[];
begin
  fields:=case t
    when 'page.home' then ''
    when 'menu.main' then 'language_label'
    when 'section.hero' then 'title accent intro quick_subtitle'
    when 'section.services' then 'eyebrow title accent help_title'
    when 'section.method' then 'eyebrow title accent discuss_heading discuss_body agreement_heading agreement_body advice_heading advice_body'
    when 'section.training' then 'eyebrow title accent intro detail exercise_heading scenario quote response_heading response_quote'
    when 'section.library' then 'eyebrow title accent'
    when 'section.faq' then 'eyebrow title accent prompt'
    when 'section.closing' then 'title accent body'
    when 'menu.footer' then 'copyright'
    when 'interface.crov' then 'section_label title intro benefit_title benefit_body'
    when 'interface.privacy' then 'section_label title intro employee_title employee_body visit_title visit_body'
    when 'interface.cookies' then 'title body privacy_label decline_label allow_label storage_error footer_label notice_title notice_body'
    when 'interface.contact' then 'section_label title sent_section sent_title subject_label name_label email_label phone_label preference_label by_email by_phone message_label optional_label message_hint send_error submit_label sending_label call_prompt errors responses'
    when 'interface.compare' then 'call_prompt'
    when 'page.library' then 'title intro more_label read_label next_label back_label sources_label'
    when 'page.standard' then 'title accent summary'
    when 'article.article' then 'title accent summary'
    when 'category.category' then 'title'
    when 'topic.topic' then 'title'
    when 'faq.faq' then 'question answer'
    when 'cta.button' then 'label'
    when 'cta.callout' then 'label question explanation'
    when 'service.single' then 'name description points section_label note detail_description detail_points rate_label unit_label detail_rate_label'
    when 'service.comparison' then 'name description points section_label note'
    else null end;
  if fields is null or c::text ~ '<[/!a-zA-Z]' then return false; end if;
  names:=string_to_array(fields,' ');
  required:=array_remove(names,'accent');
  if t='page.standard' then required:=array['title']; end if;
  if t='service.single' then required:=array['name','description','section_label','detail_description']; end if;
  if not c ?& required then return false; end if;
  for k,v in select key,value from jsonb_each(c) loop
    if k<>all(names) then return false; end if;
    if k in ('points','detail_points') then
      if jsonb_typeof(v)<>'array' then return false; end if;
      if exists (select from jsonb_array_elements(v) a where jsonb_typeof(a)<>'string' or btrim(a#>>'{}')='') then return false; end if;
    elsif k in ('errors','responses') then
      if jsonb_typeof(v)<>'object' then return false; end if;
      if k='errors' and (not v ?& array['name','email','invalidEmail','phone','invalidPhone','channel']
        or (select count(*) from jsonb_each(v))<>6) then return false; end if;
      if k='responses' and (not v ?& array['email','phone'] or (select count(*) from jsonb_each(v))<>2)
        then return false; end if;
      if exists (select from jsonb_each(v) e where jsonb_typeof(e.value)<>'string' or btrim(e.value#>>'{}')='')
        then return false; end if;
    elsif jsonb_typeof(v)<>'string' or (k=any(required) and btrim(c->>k)='') then return false;
    end if;
  end loop;
  return true;
end $$;

create function cms.zone_allowed(t text, z text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select case
  when z='body' then t in ('page.standard','article.article') and b in ('paragraph','heading','quote','cta')
  when z='sections' then t in ('page.home','page.library') and b='section'
  when z='cards' then t='section.services' and b='service'
  when z='questions' then t='section.faq' and b='faq'
  when z='related' then t='article.article' and b='related'
  when b<>'cta' then false
  else case t
    when 'menu.main' then z in ('header.contact','mobile.contact')
    when 'section.hero' then z in ('hero.primary','hero.secondary','hero.credential','hero.quick')
    when 'section.services' then z in ('services.help')
    when 'section.method' then z in ('method.contact')
    when 'section.training' then z in ('training.primary','training.exercise')
    when 'section.faq' then z in ('faq.contact')
    when 'section.closing' then z in ('closing.primary')
    when 'interface.crov' then z in ('crov.contact')
    when 'faq.faq' then z='faq.action'
    when 'service.single' then z in ('card.action','detail.action')
    when 'service.comparison' then z in ('card.action','plan.action')
    when 'page.standard' then z='end'
    when 'article.article' then z='end'
    else false end
  end
$$;

create function cms.validate_live() returns void
language plpgsql set search_path = '' as $$
declare site cms.site_versions; bad record;
begin
  select s.* into site from cms.items i join cms.site_versions s on i.live_id=s.revision_id where i.kind='site';
  if site.revision_id is null or not exists (select from cms.site_languages where revision_id=site.revision_id and is_default)
    or not exists (select from pg_timezone_names where name=site.timezone)
    or not exists (select from cms.items i join cms.revisions r on r.id=i.live_id where i.id=site.home_id and i.kind='page' and r.template='home')
    or not exists (select from cms.items i join cms.revisions r on r.id=i.live_id where i.id=site.library_id and i.kind='page' and r.template='library')
    then raise exception 'cms.site_incomplete'; end if;

  select i.stable_key, l.locale into bad
    from cms.items i join cms.revisions r on r.id=i.live_id
    cross join cms.site_languages l
    left join cms.translations tr on tr.revision_id=r.id and tr.locale=l.locale
    where l.revision_id=site.revision_id and i.kind<>'site' and
      (tr.state is distinct from 'ready' or cms.valid_copy(i.kind||'.'||r.template,tr.copy) is not true)
    limit 1;
  if found then raise exception 'cms.translation % %',bad.stable_key,bad.locale; end if;

  select i.stable_key,l.locale into bad
    from cms.items i join cms.revisions r on r.id=i.live_id
    join cms.site_languages l on l.revision_id=site.revision_id
    left join cms.documents d on d.revision_id=r.id
    left join cms.document_locales dl on dl.revision_id=r.id and dl.locale=l.locale
    where i.kind in ('page','article') and
     (dl.path is null or
      (l.locale='nl' and dl.path ~ '^/en/') or
      (l.locale<>'nl' and not starts_with(dl.path,'/'||lower(l.locale)||'/')) or
      ((i.id=site.home_id) <> (dl.path=case when l.locale='nl' then '/' else '/'||lower(l.locale)||'/' end)) or
      (r.template='library' and i.id<>site.library_id) or (r.template='home' and i.id<>site.home_id) or
      (i.kind='article' and (d.article_date is null or d.sort_time is null
        or not exists (select from cms.items c where c.id=d.category_id and c.kind='category' and c.live_id is not null)
        or not exists (select from cms.blocks b where b.revision_id=r.id and b.kind='paragraph' and b.visible)
        or not exists (select from cms.media_uses u where u.revision_id=r.id and u.slot='card'))))
    limit 1;
  if found then raise exception 'cms.document_incomplete % %',bad.stable_key,bad.locale; end if;

  select i.stable_key into bad from cms.items i join cms.revisions r on r.id=i.live_id
    left join cms.service_versions s on s.revision_id=i.live_id
    where i.kind='service' and (s.mode is distinct from r.template or
      (s.mode='comparison' and not exists (select from cms.plan_versions p where p.revision_id=r.id and p.visible)) or
      (s.mode='single' and exists (select from cms.plan_versions p where p.revision_id=r.id)) or
      (s.single_rate='fixed' and num_nonnulls(s.price_cents,s.unit,s.vat)<>3) or
      (s.single_rate='on_request' and exists (select from cms.translations t join cms.site_languages l on l.locale=t.locale
        where l.revision_id=site.revision_id and t.revision_id=r.id and
        (coalesce(btrim(t.copy->>'rate_label'),'')='' or coalesce(btrim(t.copy->>'detail_rate_label'),'')=''))) or
      exists (select from cms.plan_versions p join cms.site_languages l on l.revision_id=site.revision_id
        left join cms.plan_texts t on t.revision_id=p.revision_id and t.plan_id=p.plan_id and t.locale=l.locale
        where p.revision_id=r.id and p.visible and (num_nonnulls(p.price_cents,p.unit,p.vat)<>3 or coalesce(btrim(t.title),'')='')))
    limit 1;
  if found then raise exception 'cms.service_incomplete %',bad.stable_key; end if;

  select i.stable_key,b.zone into bad from cms.items i join cms.revisions r on r.id=i.live_id
    join cms.blocks b on b.revision_id=r.id
    left join cms.items target on target.id=b.ref_item_id
    left join cms.cta_versions c on c.revision_id=target.live_id
    left join cms.actions a on a.revision_id=c.revision_id and a.action_id=c.action_id
    where not cms.zone_allowed(i.kind||'.'||r.template,b.zone,b.kind)
      or (b.ref_item_id is not null and target.kind<>case b.kind when 'related' then 'article' else b.kind end)
      or (b.kind='related' and (target.id=i.id or (select count(*) from cms.blocks z where z.revision_id=r.id and z.zone='related')>3))
      or (b.ref_item_id is not null and exists (select from cms.block_texts x where x.revision_id=r.id and x.block_id=b.block_id))
      or (b.visible and (
        (b.ref_item_id is not null and target.live_id is null)
        or (b.kind='cta' and b.zone not in ('body','end') and c.style is distinct from 'button')
        or (b.zone in ('crov.contact','detail.action','plan.action') and a.kind not in ('contact','phone','external'))
        or (b.ref_item_id is null and exists (select from cms.site_languages l left join cms.block_texts t
          on t.revision_id=r.id and t.block_id=b.block_id and t.locale=l.locale
          where l.revision_id=site.revision_id and coalesce(btrim(t.body),'')=''))))
    limit 1;
  if found then raise exception 'cms.block_invalid % %',bad.stable_key,bad.zone; end if;

  select i.stable_key into bad from cms.items i join cms.revisions r on r.id=i.live_id
    left join cms.cta_versions c on c.revision_id=i.live_id
    left join cms.service_versions s on s.revision_id=i.live_id
    where (i.kind='cta' and (c.action_id is null or c.style<>r.template))
       or (site.phone_e164 is null and (c.show_phone or s.show_phone or r.show_phone))
       or exists (select from cms.menu_entries e left join cms.menu_entries p on p.revision_id=e.revision_id and p.entry_id=e.parent_id
         where e.revision_id=r.id and e.parent_id is not null and (p.parent_id is not null or p.variant<>'group'))
    limit 1;
  if found then raise exception 'cms.invalid_component %',bad.stable_key; end if;

  select i.stable_key,a.kind into bad from cms.items i join cms.actions a on a.revision_id=i.live_id
    left join cms.items target on target.id=a.target_id
    left join cms.revisions dest on dest.id=target.live_id
    left join cms.menu_entries e on e.revision_id=a.revision_id and e.action_id=a.action_id
    left join cms.cta_versions c on c.revision_id=a.revision_id and c.action_id=a.action_id
    where (e.entry_id is null and c.action_id is null) or (coalesce(e.visible,true) and (
      (a.target_id is not null and target.live_id is null) or
      case a.kind
        when 'contact' then target.kind<>'topic'
        when 'service' then target.kind<>'service'
        when 'plan' then target.kind<>'service' or not exists (select from cms.plan_versions p
          where p.revision_id=target.live_id and p.plan_id=a.plan_id and p.visible)
        when 'section' then target.kind<>'section' or not exists (select from cms.items h join cms.blocks b on b.revision_id=h.live_id
          where h.id=site.home_id and b.zone='sections' and b.ref_item_id=target.id and b.visible)
        when 'document' then target.kind not in ('page','article')
        when 'dialog' then target.kind<>'interface' or dest.template not in ('crov','privacy')
        when 'cta' then i.kind<>'menu' or target.kind<>'cta' or dest.template<>'button'
        when 'phone' then site.phone_e164 is null
        when 'email' then site.email is null
        else false end))
    limit 1;
  if found then raise exception 'cms.action_invalid % %',bad.stable_key,bad.kind; end if;

  select i.stable_key,l.locale into bad from cms.items i join cms.site_languages l on l.revision_id=site.revision_id
    where i.live_id is not null and (
      exists (select from cms.media_uses u join cms.assets a on u.asset_id=a.id
        left join cms.media_texts t on t.revision_id=u.revision_id and t.slot=u.slot and t.locale=l.locale
        where u.revision_id=i.live_id and (a.archived_at is not null or u.decorative<>(coalesce(btrim(t.alt),'')='')))
      or exists (select from cms.sources s left join cms.source_texts t on t.revision_id=s.revision_id and t.source_id=s.source_id and t.locale=l.locale
        where s.revision_id=i.live_id and coalesce(btrim(t.label),'')='')
      or exists (select from cms.menu_entries e left join cms.menu_texts t on t.revision_id=e.revision_id and t.entry_id=e.entry_id and t.locale=l.locale
        where e.revision_id=i.live_id and e.visible and e.variant in ('link','group') and coalesce(btrim(t.label),'')=''))
    limit 1;
  if found then raise exception 'cms.missing_label % %',bad.stable_key,bad.locale; end if;
end $$;

revoke all on all functions in schema cms from public, anon, authenticated, service_role;
