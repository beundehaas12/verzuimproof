-- Only published company information belongs on a site revision. Private
-- delivery settings remain in cms.contact_delivery, outside all revisions.
create function cms.valid_public_notices(notices jsonb, allowed text[]) returns boolean
language plpgsql immutable strict set search_path = '' as $$
declare part record;
begin
  if jsonb_typeof(notices)<>'object' then return false; end if;
  for part in select key,value from jsonb_each(notices) loop
    if part.key<>all(allowed) or jsonb_typeof(part.value)<>'array' then return false; end if;
    if jsonb_array_length(part.value)<>2 or jsonb_typeof(part.value->0)<>'string'
        or jsonb_typeof(part.value->1)<>'string' or length(part.value->>0)>3000
        or length(part.value->>1)>3000 then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function cms.valid_public_notices(jsonb,text[]) from public,anon,authenticated,service_role;

alter table cms.site_versions
  add column legal_name varchar(254),
  add column trade_name varchar(254),
  add column legal_form varchar(254),
  add column registered_seat varchar(254),
  add column kvk_number text check (kvk_number ~ '^[0-9]{8}$'),
  add column vat_id text check (vat_id ~ '^NL[0-9]{9}B[0-9]{2}$'),
  add column street varchar(254),
  add column house_number varchar(254),
  add column postal_code varchar(254),
  add column city varchar(254),
  add column country varchar(254),
  add column complaints_email varchar(254) check (complaints_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  add column terms_url varchar(2048) check (terms_url ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?$'),
  add column privacy_email varchar(254) check (privacy_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  add column dpo_email varchar(254) check (dpo_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  add column privacy_date date check (privacy_date between date '0001-01-01' and date '9999-12-31'),
  add column business_notices jsonb check (cms.valid_public_notices(business_notices,array[
    'scope','pricing','contract','complaints','credentials','supervision','insurance','independence'
  ])),
  add column privacy_notices jsonb check (cms.valid_public_notices(privacy_notices,array[
    'controller','maintenance','contact_summary','contact_basis','contact_required','contact_retention','phone',
    'newsletter_intro','newsletter_summary','newsletter_basis','newsletter_tracking','newsletter_retention',
    'expert_intro','expert_sharing','expert_retention',
    'employee_role','employee_source','employee_security','logs','log_retention','cookies','analytics',
    'recipients','transfers','rights','withdrawal','authority','decisions'
  ]));

-- Older open tabs submit the old site shape. After the first save with the
-- new editor, reject an obsolete write instead of silently clearing details.
-- An intentional clear uses empty objects for the two sets of notices.
create function cms.require_details_editor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select from cms.revisions r join cms.site_versions prior on prior.revision_id=r.based_on_id
    where r.id=new.revision_id and prior.privacy_notices is not null
  ) then raise exception 'cms.review_changed'; end if;
  return new;
end $$;
revoke all on function cms.require_details_editor() from public,anon,authenticated,service_role;
create trigger require_details_editor before insert on cms.site_versions
  for each row when (new.privacy_notices is null) execute function cms.require_details_editor();

-- Keep the maintenance gate intact. Use a positive list, never a site or workspace dump.
create or replace function cms.website_access(requested text,number integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare paused boolean; page jsonb; tag text;
begin
  select enabled into strict paused from cms.site_availability;
  if requested='maintenance' or (paused and (auth.uid() is null or cms.check_admin_session() is not true)) then
    return jsonb_build_object('status',503,'maintenance',true) ||
      coalesce((select jsonb_build_object('phone',s.phone_display,'tel',s.phone_e164,
        'details',jsonb_strip_nulls(jsonb_build_object(
          'legal_name',s.legal_name,'trade_name',s.trade_name,'legal_form',s.legal_form,
          'registered_seat',s.registered_seat,'kvk_number',s.kvk_number,'vat_id',s.vat_id,
          'street',s.street,'house_number',s.house_number,'postal_code',s.postal_code,
          'city',s.city,'country',s.country,'email',s.email,'complaints_email',s.complaints_email,
          'terms_url',s.terms_url,'privacy_email',s.privacy_email,'dpo_email',s.dpo_email,
          'privacy_date',s.privacy_date,'business_notices',s.business_notices,
          'privacy_notices',(select jsonb_object_agg(k,v) from jsonb_each(s.privacy_notices) t(k,v)
             where k in ('controller','maintenance','phone','contact_basis','contact_retention','logs',
               'log_retention','recipients','transfers','rights','withdrawal','authority')))),
        'languages',(select jsonb_agg(l.locale order by l.locale) from cms.site_languages l
          where l.revision_id=i.live_id))
        from cms.items i join cms.site_versions s on s.revision_id=i.live_id
        where i.kind='site' and i.stable_key='site.main'),'{}'::jsonb);
  end if;
  page:=cms.localized_website(requested,number);
  if not paused and requested <> 'sitemap' and page->>'status'='200' and auth.uid() is null then
    select measurement_id into tag from cms.site_analytics where singleton;
    if tag is not null then return page || jsonb_build_object('measurementId',tag); end if;
  end if;
  return page;
end $$;
