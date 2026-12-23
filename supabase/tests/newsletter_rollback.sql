-- Run as postgres. No test subscriber is committed.
begin;
set local statement_timeout='5s';
do $$
begin
  if has_table_privilege('anon','cms.newsletter_subscribers','select') or
     has_table_privilege('authenticated','cms.newsletter_subscribers','select') or
     has_function_privilege('anon','public.vp_cms(text,jsonb)','execute')
  then raise exception 'subscriber access granted'; end if;
end $$;
set local role anon;
do $$
declare address text:=gen_random_uuid()::text||'@example.invalid';
begin
  if public.vp_newsletter_signup(' '||upper(address)||' ',' Zoë ','nl') is not true or
     public.vp_newsletter_signup(address,'Tom','en') is not false
  then raise exception 'duplicate check failed'; end if;
  begin
    perform public.vp_newsletter_signup(address,'   ','nl');
    raise exception 'empty first name accepted';
  exception when invalid_parameter_value then
    if sqlerrm<>'newsletter.invalid' then raise; end if;
  end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  begin
    perform public.vp_cms('newsletter','{}');
    raise exception 'non-owner could list subscribers';
  exception when insufficient_privilege then
    if sqlerrm<>'cms.access_denied' then raise; end if;
  end;
  begin
    perform public.vp_cms('newsletter_remove','{"id":-1}');
    raise exception 'non-owner could manage subscribers';
  exception when insufficient_privilege then
    if sqlerrm<>'cms.access_denied' then raise; end if;
  end;
end $$;
reset role;
rollback;
