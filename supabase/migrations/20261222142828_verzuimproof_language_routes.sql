-- If a locale is turned off, send existing links to their equivalent in the active locale.
create function cms.localized_website(requested text, number integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare lang text; dest text; active text; page jsonb;
begin
  if requested='sitemap' then return cms.website(requested,number); end if;
  lang:=case when requested like '/en/%' then 'en' else 'nl' end;
  select l.locale into active from cms.items i join cms.site_languages l on i.live_id=l.revision_id
    where i.kind='site' and l.locale=lang;
  if found then return cms.website(requested,number); end if;
  dest:=case when lang='nl' then '/en'||regexp_replace(requested,'^/kennisbank/','/knowledge-base/')
      else regexp_replace(substr(requested,4),'^/knowledge-base/','/kennisbank/') end;
  page:=cms.website(dest,number);
  if page->>'status' in ('200','301') then
    dest:=page->>'path';
    if number>1 and (page->>'library')::boolean then
      dest:=dest||case when lang='nl' then 'page/' else 'pagina/' end||number||'/';
    end if;
    return jsonb_build_object('status',301,'path',dest);
  end if;
  return page;
end $$;
create or replace function public.vp_website(requested text,number integer default 1) returns jsonb
language sql stable security invoker set search_path = ''
begin atomic select cms.localized_website(requested,number); end;
revoke all on function cms.localized_website(text,integer),cms.website(text,integer),public.vp_website(text,integer)
  from public,anon,authenticated,service_role;
grant execute on function cms.localized_website(text,integer),public.vp_website(text,integer) to anon,authenticated;
notify pgrst,'reload schema';