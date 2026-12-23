-- Run as postgres. No test subscriber is committed.
begin;
set local statement_timeout='5s';
do $$
begin
  if has_table_privilege('anon','cms.newsletter_subscribers','select') or
     has_table_privilege('anon','cms.newsletter_subscribers','delete') or
     has_table_privilege('anon','cms.newsletter_subscribers','update') or
     has_table_privilege('authenticated','cms.newsletter_subscribers','select') or
     has_function_privilege('anon','public.vp_cms(text,jsonb)','execute')
  then raise exception 'subscriber access granted'; end if;
end $$;
set local role anon;
do $$
declare
  address text:=gen_random_uuid()::text||'@example.invalid';
  other text:=gen_random_uuid()::text||'@example.invalid';
begin
  if public.vp_newsletter_signup(' '||upper(address)||' ','nl') is not true or
     public.vp_newsletter_signup(address,'en') is not false
  then raise exception 'duplicate check failed'; end if;
  if public.vp_newsletter_unsubscribe(other) is not true or
     public.vp_newsletter_signup(other,'en') is not true or
     public.vp_newsletter_unsubscribe(' '||upper(address)||' ') is not true or
     public.vp_newsletter_unsubscribe(address) is not true or
     public.vp_newsletter_signup(other,'nl') is not false or
     public.vp_newsletter_signup(address,'en') is not true or
     public.vp_newsletter_signup(address,'nl') is not false
  then raise exception 'unsubscribe, address isolation or new signup failed'; end if;
  begin
    perform public.vp_newsletter_unsubscribe('');
    raise exception 'empty unsubscribe address accepted';
  exception when invalid_parameter_value then
    if sqlerrm<>'newsletter.invalid' then raise; end if;
  end;
  begin
    perform public.vp_newsletter_signup('   ','nl');
    raise exception 'empty email accepted';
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
