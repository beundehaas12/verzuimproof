-- Verzuimproof. Private application schema. No API role or login inherits these roles.
create schema cms;
revoke all on schema cms from public, anon, authenticated, service_role;
alter default privileges in schema cms revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema cms revoke all on sequences from public, anon, authenticated, service_role;
alter default privileges in schema cms revoke all on functions from public, anon, authenticated, service_role;
create role vp_cms nologin noinherit nobypassrls;
create role vp_site nologin noinherit nobypassrls;
create role vp_worker nologin noinherit nobypassrls;
grant vp_cms, vp_site, vp_worker to postgres with inherit false, set true;
grant usage on schema cms to vp_cms, vp_site, vp_worker;

create table cms.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  display_name text not null check (btrim(display_name) <> ''),
  role text not null check (role in ('owner', 'admin', 'editor')),
  disabled_at timestamptz,
  created_at timestamptz not null default now()
);

create table cms.locales (
  code text primary key,
  native_name text not null check (btrim(native_name) <> '')
);

create table cms.assets (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (btrim(bucket) <> ''),
  object_path text not null check (btrim(object_path) <> ''),
  mime_type text not null,
  bytes bigint not null check (bytes > 0),
  width int not null check (width > 0),
  height int not null check (height > 0),
  original_name text not null,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (bucket, object_path)
);

create table cms.items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('site', 'page', 'section', 'article', 'category', 'service', 'cta', 'topic', 'faq', 'menu', 'interface')),
  stable_key text unique not null check (btrim(stable_key) <> ''),
  internal_name text not null check (btrim(internal_name) <> ''),
  draft_id uuid,
  live_id uuid,
  lock_version bigint not null default 0 check (lock_version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table cms.revisions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  seq int not null check (seq > 0),
  based_on_id uuid,
  template text not null check (btrim(template) <> ''),
  show_phone boolean,
  format_version smallint not null default 1 check (format_version > 0),
  created_by uuid not null,
  updated_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sealed_at timestamptz,
  unique (item_id, seq),
  unique (item_id, id)
);

create table cms.translations (
  revision_id uuid not null,
  locale text not null,
  copy jsonb not null,
  state text not null check (state in ('draft', 'review', 'ready')),
  primary key (revision_id, locale)
);

create table cms.site_versions (
  revision_id uuid primary key,
  brand_name text not null check (btrim(brand_name) <> ''),
  phone_e164 text,
  phone_display text,
  email text,
  timezone text not null default 'Europe/Amsterdam',
  home_id uuid not null,
  library_id uuid not null
);

create table cms.site_languages (
  revision_id uuid not null,
  locale text not null,
  is_default boolean not null default false,
  position int not null check (position > 0),
  primary key (revision_id, locale),
  unique (revision_id, position)
);

create table cms.documents (
  revision_id uuid primary key,
  article_date date,
  sort_time timestamptz,
  category_id uuid,
  show_in_footer boolean not null default false,
  indexable boolean not null default true
);

create table cms.document_locales (
  revision_id uuid not null,
  locale text not null,
  path text,
  seo_title text,
  seo_description text,
  share_title text,
  share_description text,
  primary key (revision_id, locale)
);

create table cms.routes (
  path text primary key,
  item_id uuid not null,
  locale text not null,
  mode text not null check (mode in ('canonical', 'alias', 'gone')),
  changed_in uuid not null
);

create table cms.media_uses (
  revision_id uuid not null,
  slot text not null check (slot in ('hero', 'hero_mobile', 'image', 'card', 'social')),
  asset_id uuid not null,
  focal_x numeric(5,4) check (focal_x between 0 and 1),
  focal_y numeric(5,4) check (focal_y between 0 and 1),
  decorative boolean not null default false,
  primary key (revision_id, slot)
);

create table cms.media_texts (
  revision_id uuid not null,
  slot text not null,
  locale text not null,
  alt text not null,
  primary key (revision_id, slot, locale)
);

create table cms.blocks (
  revision_id uuid not null,
  block_id uuid not null,
  zone text not null check (btrim(zone) <> ''),
  position int not null check (position > 0),
  kind text not null check (kind in ('paragraph', 'heading', 'quote', 'cta', 'section', 'service', 'faq', 'related')),
  ref_item_id uuid,
  plan_id uuid,
  visible boolean not null default true,
  primary key (revision_id, block_id),
  unique (revision_id, zone, position)
);

create table cms.block_texts (
  revision_id uuid not null,
  block_id uuid not null,
  locale text not null,
  body text not null,
  primary key (revision_id, block_id, locale)
);

create table cms.sources (
  revision_id uuid not null,
  source_id uuid not null,
  position int not null check (position > 0),
  url text not null,
  primary key (revision_id, source_id),
  unique (revision_id, position)
);

create table cms.source_texts (
  revision_id uuid not null,
  source_id uuid not null,
  locale text not null,
  label text not null,
  primary key (revision_id, source_id, locale)
);

create table cms.service_versions (
  revision_id uuid primary key,
  service_id uuid not null,
  mode text not null check (mode in ('comparison', 'single')),
  icon_key text not null check (btrim(icon_key) <> ''),
  theme_key text not null check (btrim(theme_key) <> ''),
  show_card boolean not null,
  show_in_menu boolean not null,
  show_phone boolean not null,
  single_rate text check (single_rate in ('fixed', 'on_request')),
  price_cents bigint check (price_cents >= 0),
  unit text check (unit in ('file', 'month', 'year', 'hour', 'session', 'once')),
  vat text check (vat in ('excluded', 'included', 'exempt')),
  unique (revision_id, service_id)
);

create table cms.plans (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null,
  stable_key text unique not null check (btrim(stable_key) <> ''),
  unique (service_id, id)
);

create table cms.plan_versions (
  revision_id uuid not null,
  service_id uuid not null,
  plan_id uuid not null,
  position int not null check (position > 0),
  price_cents bigint check (price_cents >= 0),
  unit text check (unit in ('file', 'month', 'year', 'hour', 'session', 'once')),
  vat text check (vat in ('excluded', 'included', 'exempt')),
  visible boolean not null default true,
  primary key (revision_id, plan_id),
  unique (revision_id, position)
);

create table cms.plan_texts (
  revision_id uuid not null,
  plan_id uuid not null,
  locale text not null,
  title text not null,
  short_title text,
  description text,
  points text[] not null,
  primary key (revision_id, plan_id, locale)
);

create table cms.actions (
  revision_id uuid not null,
  action_id uuid not null,
  kind text not null check (kind in ('contact', 'service', 'plan', 'section', 'document', 'dialog', 'phone', 'email', 'external', 'cta')),
  target_id uuid,
  plan_id uuid,
  url text,
  primary key (revision_id, action_id)
);

create table cms.cta_versions (
  revision_id uuid primary key,
  style text not null check (style in ('button', 'callout')),
  action_id uuid,
  show_phone boolean not null default false
);

create table cms.menu_entries (
  revision_id uuid not null,
  entry_id uuid not null,
  parent_id uuid,
  position int not null check (position > 0),
  variant text not null check (variant in ('link', 'group', 'services_auto', 'pages_auto')),
  display_on text not null check (display_on in ('all', 'desktop', 'mobile')),
  action_id uuid,
  visible boolean not null default true,
  primary key (revision_id, entry_id),
  unique nulls not distinct (revision_id, parent_id, position),
  unique (revision_id, action_id)
);

create table cms.menu_texts (
  revision_id uuid not null,
  entry_id uuid not null,
  locale text not null,
  label text not null,
  mobile_label text,
  primary key (revision_id, entry_id, locale)
);

create table cms.releases (
  id uuid primary key default gen_random_uuid(),
  request_key uuid unique not null,
  state text not null check (state in ('pending', 'applied', 'cancelled', 'failed')),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  base_order bigint not null check (base_order >= 0),
  scheduled_at timestamptz,
  applied_by uuid,
  applied_at timestamptz,
  applied_order bigint unique check (applied_order > 0),
  cache_synced_at timestamptz,
  failure_code text
);

create table cms.release_changes (
  release_id uuid not null,
  item_id uuid not null,
  previous_id uuid,
  next_id uuid,
  primary key (release_id, item_id)
);

create table cms.activity (
  id bigint primary key generated always as identity,
  actor_id uuid,
  event text not null check (btrim(event) <> ''),
  item_id uuid,
  revision_id uuid,
  release_id uuid,
  subject_member_id uuid,
  asset_id uuid,
  occurred_at timestamptz not null default now()
);

-- Composite keys preserve revision and package ownership.
alter table cms.members add foreign key (user_id) references auth.users (id) deferrable initially immediate;
alter table cms.assets add foreign key (created_by) references cms.members (id);
alter table cms.revisions add foreign key (item_id) references cms.items (id);
alter table cms.items add foreign key (id, draft_id) references cms.revisions (item_id, id);
alter table cms.items add foreign key (id, live_id) references cms.revisions (item_id, id);
alter table cms.revisions add foreign key (item_id, based_on_id) references cms.revisions (item_id, id);
alter table cms.revisions add foreign key (created_by) references cms.members (id);
alter table cms.revisions add foreign key (updated_by) references cms.members (id);
alter table cms.translations add foreign key (revision_id) references cms.revisions (id);
alter table cms.translations add foreign key (locale) references cms.locales (code);
alter table cms.site_versions add foreign key (revision_id) references cms.revisions (id);
alter table cms.site_versions add foreign key (home_id) references cms.items (id);
alter table cms.site_versions add foreign key (library_id) references cms.items (id);
alter table cms.site_languages add foreign key (revision_id) references cms.site_versions (revision_id);
alter table cms.site_languages add foreign key (locale) references cms.locales (code);
alter table cms.documents add foreign key (revision_id) references cms.revisions (id);
alter table cms.documents add foreign key (category_id) references cms.items (id);
alter table cms.document_locales add foreign key (revision_id) references cms.documents (revision_id);
alter table cms.document_locales add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.routes add foreign key (item_id) references cms.items (id);
alter table cms.routes add foreign key (locale) references cms.locales (code);
alter table cms.routes add foreign key (changed_in) references cms.releases (id);
alter table cms.media_uses add foreign key (revision_id) references cms.revisions (id);
alter table cms.media_uses add foreign key (asset_id) references cms.assets (id);
alter table cms.media_texts add foreign key (revision_id, slot) references cms.media_uses (revision_id, slot);
alter table cms.media_texts add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.blocks add foreign key (revision_id) references cms.revisions (id);
alter table cms.blocks add foreign key (ref_item_id) references cms.items (id);
alter table cms.blocks add foreign key (revision_id, plan_id) references cms.plan_versions (revision_id, plan_id);
alter table cms.block_texts add foreign key (revision_id, block_id) references cms.blocks (revision_id, block_id);
alter table cms.block_texts add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.sources add foreign key (revision_id) references cms.revisions (id);
alter table cms.source_texts add foreign key (revision_id, source_id) references cms.sources (revision_id, source_id);
alter table cms.source_texts add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.service_versions add foreign key (service_id, revision_id) references cms.revisions (item_id, id);
alter table cms.plans add foreign key (service_id) references cms.items (id);
alter table cms.plan_versions add foreign key (revision_id, service_id) references cms.service_versions (revision_id, service_id);
alter table cms.plan_versions add foreign key (service_id, plan_id) references cms.plans (service_id, id);
alter table cms.plan_texts add foreign key (revision_id, plan_id) references cms.plan_versions (revision_id, plan_id);
alter table cms.plan_texts add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.actions add foreign key (revision_id) references cms.revisions (id);
alter table cms.actions add foreign key (target_id) references cms.items (id);
alter table cms.actions add foreign key (target_id, plan_id) references cms.plans (service_id, id);
alter table cms.cta_versions add foreign key (revision_id) references cms.revisions (id);
alter table cms.cta_versions add foreign key (revision_id, action_id) references cms.actions (revision_id, action_id);
alter table cms.menu_entries add foreign key (revision_id) references cms.revisions (id);
alter table cms.menu_entries add foreign key (revision_id, parent_id) references cms.menu_entries (revision_id, entry_id);
alter table cms.menu_entries add foreign key (revision_id, action_id) references cms.actions (revision_id, action_id);
alter table cms.menu_texts add foreign key (revision_id, entry_id) references cms.menu_entries (revision_id, entry_id);
alter table cms.menu_texts add foreign key (revision_id, locale) references cms.translations (revision_id, locale);
alter table cms.releases add foreign key (requested_by) references cms.members (id);
alter table cms.releases add foreign key (applied_by) references cms.members (id);
alter table cms.release_changes add foreign key (release_id) references cms.releases (id);
alter table cms.release_changes add foreign key (item_id) references cms.items (id);
alter table cms.release_changes add foreign key (item_id, previous_id) references cms.revisions (item_id, id);
alter table cms.release_changes add foreign key (item_id, next_id) references cms.revisions (item_id, id);
alter table cms.activity add foreign key (actor_id) references cms.members (id);
alter table cms.activity add foreign key (item_id) references cms.items (id);
alter table cms.activity add foreign key (item_id, revision_id) references cms.revisions (item_id, id);
alter table cms.activity add foreign key (release_id) references cms.releases (id);
alter table cms.activity add foreign key (subject_member_id) references cms.members (id);
alter table cms.activity add foreign key (asset_id) references cms.assets (id);

create index on cms.items (kind, updated_at, id);
create index on cms.documents (sort_time, revision_id);
create index on cms.documents (category_id, sort_time);
create index on cms.routes (item_id, locale);
create index on cms.media_uses (asset_id, revision_id);
create index on cms.blocks (ref_item_id, revision_id);
create index on cms.blocks (revision_id, plan_id);
create index on cms.plan_versions (service_id, plan_id);
create index on cms.actions (target_id, revision_id);
create index on cms.actions (target_id, plan_id);
create index on cms.releases (state, scheduled_at);
create index on cms.releases (state, cache_synced_at, applied_order);
create index on cms.release_changes (item_id, previous_id);
create index on cms.release_changes (item_id, next_id);
create index on cms.activity (item_id, occurred_at);
create index on cms.activity (actor_id, occurred_at);
create index on cms.assets (created_by);
create index on cms.revisions (item_id, based_on_id);
create index on cms.revisions (created_by);
create index on cms.revisions (updated_by);
create index on cms.translations (locale);
create index on cms.site_versions (home_id);
create index on cms.site_versions (library_id);
create index on cms.site_languages (locale);
create index on cms.routes (locale);
create index on cms.routes (changed_in);
create index on cms.media_texts (revision_id, locale);
create index on cms.block_texts (revision_id, locale);
create index on cms.source_texts (revision_id, locale);
create index on cms.service_versions (service_id, revision_id);
create index on cms.plan_versions (revision_id, service_id);
create index on cms.plan_texts (revision_id, locale);
create index on cms.cta_versions (revision_id, action_id);
create index on cms.menu_texts (revision_id, locale);
create index on cms.releases (requested_by);
create index on cms.releases (applied_by);
create index on cms.activity (item_id, revision_id);
create index on cms.activity (release_id);
create index on cms.activity (subject_member_id);
create index on cms.activity (asset_id);

alter table cms.members add check (disabled_at is not null or user_id is not null);
alter table cms.locales add check (code ~ '^[a-z]{2,3}(-[A-Z]{2})?$');
alter table cms.items add check (archived_at is null or (draft_id is null and live_id is null));
alter table cms.translations add check (jsonb_typeof(copy) = 'object');
alter table cms.site_versions
  add check (home_id <> library_id),
  add check ((phone_e164 is null) = (phone_display is null)),
  add check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  add check (email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
alter table cms.media_uses add check ((focal_x is null) = (focal_y is null));
alter table cms.blocks
  add check ((kind in ('paragraph','heading','quote')) = (ref_item_id is null)),
  add check ((zone = 'plan.action') = (plan_id is not null)),
  add check (plan_id is null or kind = 'cta');
alter table cms.sources add check (url ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?$');
alter table cms.service_versions
  add check ((mode='single') = (single_rate is not null)),
  add check (single_rate is not distinct from 'fixed' or
    (price_cents is null and unit is null and vat is null));
alter table cms.actions add check (
  case kind
    when 'external' then target_id is null and plan_id is null and url is not null
      and url ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?$'
    when 'phone' then target_id is null and plan_id is null and url is null
    when 'email' then target_id is null and plan_id is null and url is null
    when 'plan' then target_id is not null and plan_id is not null and url is null
    else target_id is not null and plan_id is null and url is null end);
alter table cms.menu_entries add check (parent_id <> entry_id),
  add check ((variant='link') = (action_id is not null));
alter table cms.releases
  add check ((state='applied') = (applied_at is not null)),
  add check ((state='applied') = (applied_order is not null)),
  add check ((state='failed') = (failure_code is not null)),
  add check (state='applied' or (cache_synced_at is null and applied_by is null));
alter table cms.release_changes add check (previous_id is distinct from next_id);
alter table cms.activity add check (revision_id is null or item_id is not null);

create function cms.valid_path(p text) returns boolean
language sql immutable strict set search_path = '' as $$
  select length(p) <= 512 and p ~ '^/([a-z0-9]+(-[a-z0-9]+)*/)*$'
   and p !~ '^/([a-z]{2}/)?(admin|api|assets)/'
$$;
alter table cms.document_locales add check (cms.valid_path(path));
alter table cms.routes add check (cms.valid_path(path));

create unique index one_site on cms.items(kind) where kind='site' and archived_at is null;
create unique index one_draft on cms.revisions(item_id) where sealed_at is null;
create unique index default_language on cms.site_languages(revision_id) where is_default;
create unique index canonical_path on cms.routes(item_id,locale) where mode='canonical';
create unique index one_plan_cta on cms.blocks(revision_id,plan_id) where plan_id is not null;
create unique index one_fixed_slot on cms.blocks(revision_id,zone)
  where zone not in ('sections','cards','questions','body','related','plan.action');
create unique index one_list_entry on cms.blocks(revision_id,zone,ref_item_id)
  where zone in ('sections','cards','questions','related');
create index on cms.items(live_id) where live_id is not null;
create index on cms.items(draft_id) where draft_id is not null;
create index on cms.documents(category_id,revision_id);
insert into cms.locales (code,native_name) values ('nl','Nederlands'),('en','English');

-- Only the trusted server may supply request.jwt.claims after verifying an Auth session.
-- This private lookup avoids recursive policies on the membership table.
create function cms.actor() returns cms.members
language sql stable security definer set search_path = '' as $$
  select m from cms.members m where m.user_id=auth.uid() and m.disabled_at is null
$$;

do $access$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname='cms' loop
    execute format('alter table cms.%I enable row level security',t);
    if t in ('members','activity') then
      execute format('create policy managers_read on cms.%I for select to vp_cms
        using ((select (cms.actor()).role) in (''owner'',''admin''))',t);
    else
      execute format('create policy staff_read on cms.%I for select to vp_cms
        using ((select (cms.actor()).id) is not null)',t);
    end if;
  end loop;
end
$access$;

revoke all on all tables in schema cms from public, anon, authenticated, service_role;
revoke all on all sequences in schema cms from public, anon, authenticated, service_role;
revoke all on all functions in schema cms from public, anon, authenticated, service_role;
grant select on all tables in schema cms to vp_cms;
grant execute on function cms.actor() to vp_cms;
