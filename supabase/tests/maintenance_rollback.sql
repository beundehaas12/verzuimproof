-- Uncommitted changes are visible only to this test. Never use a real user's JWT.
begin;
set local lock_timeout='2s';
set local statement_timeout='5s';
do $$
begin
  if has_table_privilege('anon','cms.site_availability','select') or
     has_table_privilege('authenticated','cms.site_availability','update') or
     has_function_privilege('anon','public.vp_cms(text,jsonb)','execute')
  then raise exception 'anonymous access to management'; end if;
end $$;
update cms.site_availability set enabled=true where singleton;
set local role anon;
do $$
declare path text; page jsonb;
begin
  foreach path in array array['/','/en/','/kennisbank/wia-aanvraag/','sitemap'] loop
    page:=public.vp_website(path,1);
    if not (page @> '{"maintenance":true,"status":503}') or page ?| array['items','assets','paths']
      then raise exception 'maintenance gate failed for %',path; end if;
  end loop;
end $$;
reset role;
set local role authenticated;
do $$
begin
  if public.vp_website('/',1)->>'status' is distinct from '503' then raise exception 'unverified access'; end if;
  begin
    perform public.vp_cms('maintenance','{"enabled":false,"revision":0}');
    raise exception 'unverified update';
  exception when insufficient_privilege then
    if sqlerrm<>'cms.access_denied' then raise; end if;
  end;
end $$;
reset role;
update cms.site_availability set enabled=false where singleton;
set local role anon;
select public.vp_website('/',1)->>'status' as normal_home,
       public.vp_website('maintenance',1)->>'status' as visitor_preview;
rollback;
