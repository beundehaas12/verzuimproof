-- Store the editable display labels alongside their structured counterparts.
alter table cms.plan_texts add column unit_label text;
alter table cms.documents add column local_time text check (local_time is null or local_time ~ '^T[0-9]{2}:[0-9]{2}:[0-9]{2}([+-][0-9]{2}:[0-9]{2}|Z)?$');
alter table cms.items add column intent text not null default 'publish'
  check (intent in ('publish','keep','remove'));
alter table cms.revisions add column editor_name text;
create or replace function cms.valid_copy(t text, c jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare fields text; k text; v jsonb; names text[]; required text[];
begin
  fields:=case t
    when 'page.home' then ''
    when 'menu.main' then 'language_label language_code'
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
    when 'service.comparison' then 'name description points section_label note unit_label'
    else null end;
  if fields is null or c::text ~ '<[/!a-zA-Z]' then return false; end if;
  names:=string_to_array(fields,' ');
  required:=array_remove(names,'accent');
  if t='menu.main' then required:=array['language_label']; end if;
  if t='service.comparison' then required:=array['name','description','section_label','points']; end if;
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
revoke all on function cms.valid_copy(text,jsonb) from public, anon, authenticated, service_role;
