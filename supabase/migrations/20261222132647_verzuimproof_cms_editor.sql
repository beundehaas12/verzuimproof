-- Write access only through authenticated server operations. No arbitrary table DML.
create function cms.require_actor(allowed text[]) returns cms.members
language plpgsql stable set search_path = '' as $$
declare m cms.members := cms.actor();
begin
  if m.id is null or not (m.role=any(allowed)) then
    raise exception 'cms.access_denied' using errcode='42501';
  end if;
  return m;
end $$;

create function cms.member_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='DELETE' then raise exception 'cms.disable_member_instead'; end if;
  if old.role='owner' and old.disabled_at is null and
     (new.role<>'owner' or new.disabled_at is not null) then
    perform pg_advisory_xact_lock(834221,1);
    if not exists (select from cms.members where id<>old.id and role='owner' and disabled_at is null)
      then raise exception 'cms.last_owner'; end if;
  end if;
  return new;
end $$;
create trigger guard_owner before update or delete on cms.members
for each row execute function cms.member_guard();

create function cms.manage_member(account uuid, display_name text, access_role text, enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m cms.members; result uuid;
begin
  perform pg_advisory_xact_lock(834221,1);
  m:=cms.require_actor(array['owner']);
  if account is null or enabled is null then raise exception 'cms.account_required'; end if;
  insert into cms.members(user_id,display_name,role,disabled_at)
    values(account,display_name,access_role,case when not enabled then now() end)
    on conflict(user_id) do update set display_name=excluded.display_name,
      role=excluded.role, disabled_at=excluded.disabled_at returning id into result;
  insert into cms.activity(actor_id,event,subject_member_id)
    values(m.id,case when enabled then 'member.'||access_role else 'member.disabled' end,result);
  return result;
end $$;

create function cms.guard_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.id,new.kind,new.stable_key) is distinct from (old.id,old.kind,old.stable_key)
    then raise exception 'cms.identity_immutable'; end if;
  if new.archived_at is not null and old.archived_at is null and exists (
    select from cms.release_changes c join cms.releases r on r.id=c.release_id
    where c.item_id=old.id and r.state='pending'
  ) then raise exception 'cms.scheduled'; end if;
  return new;
end $$;
create trigger fixed_item before update on cms.items for each row execute function cms.guard_item();

create function cms.guard_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op<>'INSERT' and old.sealed_at is not null then raise exception 'cms.sealed'; end if;
  if tg_op='DELETE' then return old; end if;
  if tg_op='UPDATE' and (old.id,old.item_id,old.seq,old.based_on_id) is distinct from
                          (new.id,new.item_id,new.seq,new.based_on_id)
    then raise exception 'cms.revision_identity'; end if;
  if new.based_on_id is not null and not exists (
    select from cms.revisions r where r.item_id=new.item_id and r.id=new.based_on_id
      and r.seq<new.seq and r.sealed_at is not null
  ) then raise exception 'cms.invalid_base'; end if;
  return new;
end $$;
create trigger protect_version before insert or update or delete on cms.revisions
for each row execute function cms.guard_revision();

create function cms.validate_pointers() returns trigger
language plpgsql set search_path = '' as $$
declare k uuid;
begin
  if tg_table_name='items' then k:=new.id;
  elsif tg_op='DELETE' then k:=old.item_id;
  else k:=new.item_id;
  end if;
  if exists (select from cms.items i where i.id=k and (
     i.draft_id is distinct from (select r.id from cms.revisions r where r.item_id=i.id and r.sealed_at is null)
     or (i.live_id is not null and not exists (select from cms.revisions r where r.id=i.live_id and r.sealed_at is not null))
  )) then raise exception 'cms.inconsistent_pointers %', k; end if;
  return null;
end $$;
create constraint trigger check_item_pointer after insert or update on cms.items
deferrable initially deferred for each row execute function cms.validate_pointers();
create constraint trigger check_revision_pointer after insert or update or delete on cms.revisions
deferrable initially deferred for each row execute function cms.validate_pointers();

create function cms.guard_child() returns trigger
language plpgsql set search_path = '' as $$
declare rev uuid;
begin
  if tg_op='UPDATE' and old.revision_id<>new.revision_id then raise exception 'cms.cannot_move_revision'; end if;
  if tg_op='DELETE' then rev:=old.revision_id; else rev:=new.revision_id; end if;
  perform from cms.revisions where id=rev and sealed_at is null for update;
  if not found then raise exception 'cms.sealed_or_missing %',rev; end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
do $guard$
declare t text;
begin
  foreach t in array array['translations','site_versions','site_languages','documents','document_locales','media_uses','media_texts','service_versions','plan_versions','plan_texts','blocks','block_texts','sources','source_texts','actions','cta_versions','menu_entries','menu_texts'] loop
    execute format('create trigger protect_version before insert or update or delete on cms.%I
                    for each row execute function cms.guard_child()',t);
  end loop;
end $guard$;

-- A snapshot is one item, not the entire workspace. Input row keys never control SQL identifiers.
-- All provided child rows receive the server-selected revision_id.
create function cms.save_draft(item uuid, expected bigint, data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m cms.members := cms.require_actor(array['owner','admin','editor']);
  i cms.items; r uuid; base uuid; t text; k text; chunk jsonb; n int; plan jsonb;
  children constant text[] := array['translations','site_versions','site_languages','documents','document_locales','media_uses','media_texts','service_versions','plan_versions','plan_texts','blocks','block_texts','sources','source_texts','actions','cta_versions','menu_entries','menu_texts'];
begin
  if data is null or jsonb_typeof(data)<>'object' or exists (
    select from jsonb_object_keys(data) f where f<>all(children ||
      array['kind','stable_key','internal_name','template','show_phone','based_on_id','plans'])
  ) then raise exception 'cms.invalid_snapshot'; end if;
  if item is null then
    if expected is distinct from 0 then raise exception 'cms.version_conflict'; end if;
    insert into cms.items(kind,stable_key,internal_name)
      values(data->>'kind',coalesce(data->>'stable_key',gen_random_uuid()::text),data->>'internal_name')
      returning * into i;
  else
    select * into strict i from cms.items where id=item and archived_at is null for update;
    if i.lock_version is distinct from expected then raise exception 'cms.version_conflict'; end if;
    if data->>'kind'<>i.kind or data->>'stable_key'<>i.stable_key then raise exception 'cms.identity_immutable'; end if;
  end if;
  if m.role='editor' and i.kind not in ('page','article','section','faq','category','cta')
    then raise exception 'cms.access_denied' using errcode='42501'; end if;
  k:=data->>'template';
  if not coalesce(case i.kind
    when 'section' then k in ('hero','services','method','training','library','faq','closing')
    when 'page' then k in ('home','standard','library')
    when 'service' then k in ('single','comparison')
    when 'cta' then k in ('button','callout')
    when 'menu' then k in ('main','footer')
    when 'interface' then k in ('crov','privacy','cookies','contact','compare')
    when 'site' then k='site.main'
    else k=i.kind end,false) then raise exception 'cms.invalid_template'; end if;
  if i.draft_id is null then
    select coalesce(max(seq),0)+1 into n from cms.revisions where item_id=i.id;
    base:=coalesce((data->>'based_on_id')::uuid,i.live_id);
    insert into cms.revisions(item_id,seq,template,based_on_id,show_phone,created_by,updated_by)
      values(i.id,n,k,base,(data->>'show_phone')::boolean,m.id,m.id) returning id into r;
  else
    r:=i.draft_id;
    update cms.revisions set updated_by=m.id,updated_at=clock_timestamp(),template=k,
      show_phone=(data->>'show_phone')::boolean where id=r;
    for n in reverse cardinality(children)..1 loop
      execute format('delete from cms.%I where revision_id=$1',children[n]) using r;
    end loop;
  end if;
  if data ? 'plans' then
    if i.kind<>'service' then raise exception 'cms.service_required'; end if;
    for plan in select value from jsonb_array_elements(data->'plans') loop
      insert into cms.plans(id,service_id,stable_key) values((plan->>'id')::uuid,i.id,plan->>'stable_key')
        on conflict (id) do nothing;
      if not exists (select from cms.plans p where p.id=(plan->>'id')::uuid and p.service_id=i.id
          and p.stable_key=plan->>'stable_key') then raise exception 'cms.plan_identity'; end if;
    end loop;
  end if;
  foreach t in array children loop
    if not data ? t then continue; end if;
    if not (case
      when t in ('site_versions','site_languages') then i.kind='site'
      when t in ('documents','document_locales') then i.kind in ('article','page')
      when t in ('service_versions','plan_versions','plan_texts') then i.kind='service'
      when t='cta_versions' then i.kind='cta'
      when t='actions' then i.kind in ('cta','menu')
      when t in ('menu_entries','menu_texts') then i.kind='menu'
      when t in ('blocks','block_texts') then i.kind in ('article','page','section','faq','service','interface','menu')
      when t in ('sources','source_texts') then i.kind in ('article','faq','page')
      when t in ('media_uses','media_texts') then i.kind in ('article','page','section')
      else t='translations' end) then raise exception 'cms.wrong_details %',t; end if;
    select jsonb_agg(x || jsonb_build_object('revision_id',r)
      || case when t in ('service_versions','plan_versions') then jsonb_build_object('service_id',i.id)
              else '{}'::jsonb end) into chunk from jsonb_array_elements(data->t) x;
    if chunk is not null then
      execute format('insert into cms.%I select * from jsonb_populate_recordset(null::cms.%I,$1)',t,t)
        using chunk;
    end if;
  end loop;
  update cms.items set draft_id=r,lock_version=lock_version+1,updated_at=clock_timestamp(),
    internal_name=coalesce(data->>'internal_name',internal_name) where id=i.id;
  insert into cms.activity(actor_id,event,item_id,revision_id) values(m.id,'draft.saved',i.id,r);
  return jsonb_build_object('item_id',i.id,'revision_id',r,'lock_version',expected+1);
end $$;

revoke all on all functions in schema cms from public, anon, authenticated, service_role;
grant execute on function cms.manage_member(uuid,text,text,boolean),
  cms.save_draft(uuid,bigint,jsonb) to vp_cms;
