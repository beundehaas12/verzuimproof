-- The card on the hero photo can display a full CTA, like an article callout.
-- Keep earlier button-only versions restorable and other section slots button-only.
do $migration$
declare
  definition text := pg_get_functiondef('cms.validate_live()'::regprocedure);
  before_clause text := $old$b.zone not in ('body','end') and c.style is distinct from 'button'$old$;
  after_clause text := $new$b.zone not in ('body','end','hero.quick') and c.style is distinct from 'button'$new$;
begin
  if position(after_clause in definition)>0 then return; end if;
  if array_length(string_to_array(definition,before_clause),1)<>2 then
    raise exception 'Unexpected CMS placement rules';
  end if;
  execute replace(definition,before_clause,after_clause);
end $migration$;

-- Upgrade only the original, unedited library link. Publish a new revision via
-- the regular validation and release mechanism, leaving the old version intact.
do $migration$
declare
  card cms.items;
  owner_id uuid;
  destination uuid;
  action_key uuid;
  revision uuid;
  release_key uuid;
begin
  perform pg_advisory_xact_lock(834221,2);
  select * into card from cms.items where stable_key='cta.original-section-hero-3' for update;
  if not found or card.lock_version<>1 or card.draft_id is not null or card.archived_at is not null
      or card.internal_name<>'Kennisbank' then return; end if;
  select c.action_id into action_key from cms.cta_versions c
    join cms.actions a on a.revision_id=c.revision_id and a.action_id=c.action_id
    join cms.items target on target.id=a.target_id
    where c.revision_id=card.live_id and c.style='button' and a.kind='section'
      and target.stable_key='section.library';
  if not found then return; end if;

  if not exists (select from cms.items i join cms.blocks b on b.revision_id=i.live_id
       where i.stable_key='section.hero' and b.zone='hero.quick' and b.ref_item_id=card.id)
    or exists (select from cms.items i join cms.blocks b on b.revision_id in (i.live_id,i.draft_id)
       where b.ref_item_id=card.id and b.zone<>'hero.quick')
    or exists (select from cms.release_changes c join cms.releases r on r.id=c.release_id
       where r.state='pending' and c.item_id=card.id)
    then raise exception 'The hero CTA has changed placements or is scheduled'; end if;

  select id into strict owner_id from cms.members where role='owner' and disabled_at is null;
  select id into strict destination from cms.items where stable_key='service.dossier' and live_id is not null;
  insert into cms.revisions(item_id,seq,based_on_id,template,created_by,updated_by)
    select card.id,coalesce(max(seq),0)+1,card.live_id,'callout',owner_id,owner_id
    from cms.revisions where item_id=card.id returning id into revision;
  insert into cms.translations(revision_id,locale,copy,state) values
    (revision,'nl',jsonb_build_object('question','Doe de dossiercheck',
      'explanation','Weet je zeker dat je verzuimdossier klopt en compleet is?',
      'label','Bekijk opties en tarieven'),'ready'),
    (revision,'en',jsonb_build_object('question','Get your file reviewed',
      'explanation','Are you sure your sickness absence file is accurate and complete?',
      'label','See options and pricing'),'ready');
  insert into cms.actions(revision_id,action_id,kind,target_id) values(revision,action_key,'service',destination);
  insert into cms.cta_versions(revision_id,style,action_id,show_phone) values(revision,'callout',action_key,false);
  update cms.revisions set sealed_at=clock_timestamp() where id=revision;
  update cms.items set internal_name='Doe de dossiercheck' where id=card.id;
  insert into cms.releases(request_key,state,requested_by,base_order)
    values(gen_random_uuid(),'pending',owner_id,cms.live_order()) returning id into release_key;
  insert into cms.release_changes(release_id,item_id,previous_id,next_id)
    values(release_key,card.id,card.live_id,revision);
  perform cms.activate_release(release_key,owner_id);
end $migration$;
