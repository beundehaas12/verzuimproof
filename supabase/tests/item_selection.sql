-- Use temporary pointers only. No account data or authenticated sessions required.
begin;
do $test$
declare owner_id uuid; item uuid; rev uuid; selected uuid; batch jsonb;
begin
  select id into strict owner_id from cms.members where disabled_at is null and role='owner';
  for n in 1..3 loop
    item:=gen_random_uuid();
    rev:=gen_random_uuid();
    insert into cms.items(id,kind,stable_key,internal_name,intent)
      values(item,'article','article.test-'||item,'Rollback check',case when n=3 then 'keep' else 'publish' end);
    insert into cms.revisions(id,item_id,seq,template,created_by,updated_by)
      values(rev,item,1,'article',owner_id,owner_id);
    update cms.items set draft_id=rev where id=item;
    if n=1 then selected:=item; end if;
  end loop;
  batch:=cms.item_selection(jsonb_build_array(selected,item));
  if jsonb_array_length(batch) is distinct from 1 or batch->0->>'item_id' is distinct from selected::text
    or cms.item_selection('[]') is not null or cms.item_selection(null) is not null
    or has_function_privilege('authenticated','cms.item_selection(jsonb)','execute')
    then raise exception 'Unexpected save selection'; end if;
end $test$;
set local role authenticated;
set constraints all immediate;
select current_user as checked_as;
rollback;
