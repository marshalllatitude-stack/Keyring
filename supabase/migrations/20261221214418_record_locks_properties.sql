-- Keyring platform core, migration 2: record locks, permissions per object, pick lists,
-- owners, contacts, vendors, properties, access codes, links, appliances and parts, accounts.
-- Modeled on Base44 prompts PH1-PH4 and object dictionary v2 (Product Architecture, section 9).

------------------------------------------------------------------------------------------
-- 1. Permissions per object
------------------------------------------------------------------------------------------

-- Orgs where the signed-in person may do p_action (read|create|edit|delete) on p_object.
-- Policies use it as "org_id in (select app.orgs_with(...))" so it runs once per query, not per row.
-- 'own' is not granted here: these objects have no per-person owner. Tasks and time will add it.
create function app.orgs_with(p_object text, p_action text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.org_id
  from memberships m join profiles p on p.id = m.profile_id and p.org_id = m.org_id
  where m.user_id = auth.uid() and m.active
    and (p.is_admin or p.permissions -> p_object ->> p_action in ('all', 'true'));
$$;

create function app.my_orgs() returns setof uuid
language sql stable security definer set search_path = public as $$
  select org_id from memberships where user_id = auth.uid() and active;
$$;

create function app.default_permissions(p_profile text) returns jsonb
language sql immutable as $$
  select case p_profile
    when 'Manager' then '{
      "properties":{"read":"all","create":true,"edit":"all","delete":"none"},
      "owners":{"read":"all","create":true,"edit":"all","delete":"none"},
      "vendors":{"read":"all","create":true,"edit":"all","delete":"none"}}'::jsonb
    when 'Field' then '{
      "properties":{"read":"all","create":false,"edit":"none","delete":"none"},
      "owners":{"read":"none","create":false,"edit":"none","delete":"none"},
      "vendors":{"read":"all","create":false,"edit":"none","delete":"none"}}'::jsonb
    else '{}'::jsonb end;
$$;

update public.profiles set permissions = app.default_permissions(name)
 where not is_admin and permissions = '{}'::jsonb and name in ('Manager', 'Field');

-- A membership can only use a role from its own org.
alter table public.profiles add constraint profiles_org_id_key unique (org_id, id);
alter table public.memberships add constraint memberships_org_id_key unique (org_id, id);
alter table public.memberships add constraint memberships_profile_same_org
  foreign key (org_id, profile_id) references public.profiles(org_id, id);
create index memberships_profile_idx on public.memberships(org_id, profile_id);

------------------------------------------------------------------------------------------
-- 2. Change log: views, no empty edits
------------------------------------------------------------------------------------------
alter table public.audit_log drop constraint audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check
  check (action in ('insert', 'update', 'delete', 'view'));

create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_org := (to_jsonb(old) ->> 'org_id')::uuid; v_id := (to_jsonb(old) ->> 'id')::uuid;
    if tg_table_name = 'organizations' then v_org := old.id; end if;
    insert into public.audit_log(org_id, table_name, record_id, action, changed_by, old_row)
    values (v_org, tg_table_name, v_id, 'delete', auth.uid(), to_jsonb(old));
    return old;
  else
    -- An update that changed nothing but the stamp isn't a change.
    if tg_op = 'UPDATE' and (to_jsonb(old) - '{updated_at,updated_by}'::text[])
                          = (to_jsonb(new) - '{updated_at,updated_by}'::text[]) then
      return new;
    end if;
    v_org := (to_jsonb(new) ->> 'org_id')::uuid; v_id := (to_jsonb(new) ->> 'id')::uuid;
    if tg_table_name = 'organizations' then v_org := new.id; end if;
    insert into public.audit_log(org_id, table_name, record_id, action, changed_by, old_row, new_row)
    values (v_org, tg_table_name, v_id, lower(tg_op), auth.uid(),
            case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
    return new;
  end if;
end $$;

-- Created/updated stamps come from the session, and a record can never move to another org.
create function app.stamp_row() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now(); new.created_by := auth.uid();
  else
    if new.org_id is distinct from old.org_id then
      raise exception 'A record can''t be moved to another company';
    end if;
    new.id := old.id; new.created_at := old.created_at; new.created_by := old.created_by;
  end if;
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;

------------------------------------------------------------------------------------------
-- 3. Locks any object can use
------------------------------------------------------------------------------------------

-- 3a. Closed months. Attach to a dated table (time, mileage, routes, invoices come later):
--   create trigger guard_period before insert or update or delete on public.time_entries
--     for each row execute function app.guard_period('work_date');
-- Extra arguments name columns that stay editable in a closed month, e.g. ('issue_date','status','paid_date').
create function app.guard_period() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_col text := tg_argv[0];
  v_free text[] := array['updated_at', 'updated_by'];
  v_day date;
begin
  if tg_op <> 'INSERT' then v_day := (to_jsonb(old) ->> v_col)::date; end if;
  if tg_nargs > 1 then v_free := v_free || tg_argv[1:]; end if;
  if tg_op = 'UPDATE' and (to_jsonb(old) - v_free) = (to_jsonb(new) - v_free) then return new; end if;

  if tg_op <> 'INSERT' and app.is_period_locked(old.org_id, v_day) then
    raise exception '% is closed. An admin can reopen it on Month Close.', to_char(v_day, 'FMMonth YYYY');
  end if;
  if tg_op <> 'DELETE' then
    v_day := (to_jsonb(new) ->> v_col)::date;
    if app.is_period_locked(new.org_id, v_day) then
      raise exception '% is closed. An admin can reopen it on Month Close.', to_char(v_day, 'FMMonth YYYY');
    end if;
    return new;
  end if;
  return old;
end $$;

-- 3b. One record frozen by hand. Unlocking keeps the row, so the history stays.
create table public.record_locks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  reason text not null check (length(trim(reason)) > 0),
  locked_by uuid not null references auth.users(id),
  locked_at timestamptz not null default now(),
  unlocked_by uuid references auth.users(id),
  unlocked_at timestamptz,
  unlock_reason text
);
create unique index record_locks_open_idx on public.record_locks(table_name, record_id) where unlocked_at is null;
create index record_locks_org_idx on public.record_locks(org_id);
create trigger audit after insert or update or delete on public.record_locks for each row execute function app.audit_row();

create function app.is_record_locked(p_table text, p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from record_locks
                 where table_name = p_table and record_id = p_id and unlocked_at is null);
$$;

-- guard_lock() protects the record itself; guard_lock('property_id','properties') also freezes it with its property.
create function app.guard_lock() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old jsonb; v_new jsonb;
begin
  if tg_op <> 'INSERT' then
    v_old := to_jsonb(old);
    if app.is_record_locked(tg_table_name, old.id) then
      raise exception 'This record is locked. An admin can unlock it.';
    end if;
  end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  if tg_nargs = 2 and (app.is_record_locked(tg_argv[1], (v_old ->> tg_argv[0])::uuid)
                    or app.is_record_locked(tg_argv[1], (v_new ->> tg_argv[0])::uuid)) then
    raise exception 'This record is locked. An admin can unlock it.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- Only tables that carry a guard_lock trigger can be locked.
create function public.lock_record(p_table text, p_id uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_lock uuid;
begin
  if not exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
                 where t.tgname = 'guard_lock' and c.relname = p_table and c.relnamespace = 'public'::regnamespace) then
    raise exception 'That kind of record can''t be locked';
  end if;
  execute format('select org_id from public.%I where id = $1 for update', p_table) into v_org using p_id;
  if v_org is null or not app.has_special(v_org, 'lock_records') then
    raise exception 'Not allowed to lock this record';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'A reason is required'; end if;
  if app.is_record_locked(p_table, p_id) then raise exception 'This record is already locked'; end if;
  insert into record_locks(org_id, table_name, record_id, reason, locked_by)
    values (v_org, p_table, p_id, trim(p_reason), auth.uid()) returning id into v_lock;
  return v_lock;
end $$;

create function public.unlock_record(p_table text, p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_lock record_locks;
begin
  select * into v_lock from record_locks where table_name = p_table and record_id = p_id and unlocked_at is null;
  if v_lock.id is null or not app.has_special(v_lock.org_id, 'lock_records') then
    raise exception 'Not allowed to unlock this record';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'A reason is required'; end if;
  update record_locks set unlocked_by = auth.uid(), unlocked_at = now(), unlock_reason = trim(p_reason)
   where id = v_lock.id;
end $$;

------------------------------------------------------------------------------------------
-- 4. Pick lists: every value is a record the org can rename, reorder, add to or retire
------------------------------------------------------------------------------------------
create table public.picklist_values (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  list text not null check (list in ('property_type','owner_type','contact_role','vendor_trade','access_kind','account_kind','bed_type')),
  label text not null check (length(trim(label)) > 0),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id)
);
create unique index picklist_values_label_idx on public.picklist_values(org_id, list, lower(label));

create function app.seed_picklists(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into picklist_values(org_id, list, label, position)
  select p_org, d.list, v.label, v.n
  from (values
    ('property_type', array['Short-term rental','Long-term rental','Other']),
    ('owner_type',    array['Person','LLC','Trust','Other']),
    ('contact_role',  array['Owner','Spouse or partner','Assistant','Accountant','Office','Technician','Other']),
    ('vendor_trade',  array['Plumber','Electrician','HVAC / Heating','Appliance repair','Handyman','Snow removal','Landscaping','Cleaning','Hot tub','Pest control','Other']),
    ('access_kind',   array['Door keypad','Garage','Building','Storage','Housekeeping keypad','Lockbox','Alarm code','Alarm verbal password','Wi-Fi network','Wi-Fi password','Smart lock programming code','Mailbox number','Keyfob number','Other']),
    ('account_kind',  array['Internet / TV','Electric','Natural gas','Propane','Water / Sewer','Trash','Smart lock','Alarm / Security','Other']),
    ('bed_type',      array['King','Queen','Full','Twin','Bunk','Queen sofa sleeper','Other'])
  ) as d(list, labels), unnest(d.labels) with ordinality as v(label, n)
  on conflict do nothing;
$$;
select app.seed_picklists(id) from public.organizations;

-- check_picklist('trade_id','vendor_trade'): the value must come from the right list. (The foreign key checks the org.)
create function app.check_picklist() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  if v_id is not null and not exists (
       select 1 from picklist_values where id = v_id and org_id = new.org_id and list = tg_argv[1]) then
    raise exception 'That value isn''t in the % list', replace(tg_argv[1], '_', ' ');
  end if;
  return new;
end $$;

------------------------------------------------------------------------------------------
-- 5. Owners, vendors, contacts
------------------------------------------------------------------------------------------

-- STR owners only (Decision 45). An owner is an entity; people are its contacts (Decision 37).
-- No SSN, EIN or bank details here, ever.
create table public.owners (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type_id uuid,
  status text not null default 'active' check (status in ('onboarding','active','former')),
  billing_email text,
  mailing_address text,
  invoice_terms_days int check (invoice_terms_days between 0 and 365),
  agreement_start date,
  notes text,
  custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object'),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, type_id) references public.picklist_values(org_id, id)
);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  trade_id uuid,
  phone text,
  email text,
  w9_on_file boolean not null default false,
  status text not null default 'active' check (status in ('active','inactive')),
  notes text,
  custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object'),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, trade_id) references public.picklist_values(org_id, id)
);
-- The same vendor is never typed twice (PH1).
create unique index vendors_name_idx on public.vendors(org_id, lower(trim(name)));

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  owner_id uuid,
  vendor_id uuid,
  name text not null check (length(trim(name)) > 0),
  role_id uuid,
  email text,
  phone text,
  gets_invoices boolean not null default false,
  gets_updates boolean not null default false,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  check (num_nonnulls(owner_id, vendor_id) = 1), -- Association joins this list when it is built
  foreign key (org_id, owner_id) references public.owners(org_id, id) on delete cascade,
  foreign key (org_id, vendor_id) references public.vendors(org_id, id) on delete cascade,
  foreign key (org_id, role_id) references public.picklist_values(org_id, id)
);
create index contacts_owner_idx on public.contacts(org_id, owner_id);
create index contacts_vendor_idx on public.contacts(org_id, vendor_id);

------------------------------------------------------------------------------------------
-- 6. Properties
------------------------------------------------------------------------------------------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type_id uuid,
  status text not null default 'active' check (status in ('onboarding','active','former')),
  address text,
  city text, -- the region used in reports (Decision 6)
  state text,
  postal_code text,
  owner_id uuid, -- one owner per property (Decision 55)
  lead_id uuid,  -- membership
  pms_listing_id text,
  bedrooms int check (bedrooms >= 0),
  bathrooms numeric(3,1) check (bathrooms >= 0 and bathrooms * 2 = trunc(bathrooms * 2)),
  sleeps int check (sleeps >= 0),
  levels int check (levels >= 0),
  guest_entries int check (guest_entries >= 0),
  hot_tub boolean not null default false,
  notes text,
  custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object'),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, type_id) references public.picklist_values(org_id, id),
  foreign key (org_id, owner_id) references public.owners(org_id, id), -- an owner with properties can't be deleted
  foreign key (org_id, lead_id) references public.memberships(org_id, id) on delete set null (lead_id)
);
create unique index properties_name_idx on public.properties(org_id, lower(trim(name)));
create index properties_owner_idx on public.properties(org_id, owner_id);
create index properties_lead_idx on public.properties(org_id, lead_id);

create table public.property_beds (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  type_id uuid not null,
  quantity int not null default 1 check (quantity > 0),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, property_id, type_id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, type_id) references public.picklist_values(org_id, id)
);

create table public.property_vendors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  vendor_id uuid not null,
  position int not null default 0,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, property_id, vendor_id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, vendor_id) references public.vendors(org_id, id) on delete cascade
);
create index property_vendors_vendor_idx on public.property_vendors(org_id, vendor_id);

create table public.property_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  label text not null check (length(trim(label)) > 0),
  url text not null check (url ~* '^https?://'),
  position int not null default 0,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade
);
create index property_links_property_idx on public.property_links(org_id, property_id);

------------------------------------------------------------------------------------------
-- 7. Appliances and parts
------------------------------------------------------------------------------------------
create table public.property_assets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  location text,
  make_model text,
  serial_number text,
  purchased_on date,
  purchased_from text,
  warranty_ends date,
  vendor_id uuid,
  notes text,
  custom_fields jsonb not null default '{}' check (jsonb_typeof(custom_fields) = 'object'),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  unique (org_id, property_id, id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, vendor_id) references public.vendors(org_id, id) on delete set null (vendor_id)
);
create index property_assets_vendor_idx on public.property_assets(org_id, vendor_id);

create table public.asset_parts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null, -- kept equal to the appliance's property by the foreign key
  asset_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  spec text,
  spares_on_hand int check (spares_on_hand >= 0), -- empty means nobody has counted yet
  replace_every_months int check (replace_every_months between 1 and 240),
  buy_url text check (buy_url ~* '^https?://'),
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, property_id, asset_id)
    references public.property_assets(org_id, property_id, id) on update cascade on delete cascade
);
create index asset_parts_asset_idx on public.asset_parts(org_id, property_id, asset_id);

-- Written only by log_part_replacement / undo_part_replacement.
create table public.part_replacements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  part_id uuid not null,
  replaced_on date not null,
  replaced_by uuid,
  spares_used int not null default 1 check (spares_used >= 0),
  spares_taken int not null default 0 check (spares_taken between 0 and spares_used), -- what really came off the shelf count
  note text,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  foreign key (org_id, part_id) references public.asset_parts(org_id, id) on delete cascade,
  foreign key (org_id, replaced_by) references public.memberships(org_id, id) on delete set null (replaced_by)
);
create index part_replacements_part_idx on public.part_replacements(org_id, part_id, replaced_on desc);
create index part_replacements_by_idx on public.part_replacements(org_id, replaced_by);

-- Last replaced and Next due are calculated, never typed. Red when past, amber within 14 days.
create view public.part_status with (security_invoker = true) as
select p.id as part_id, p.org_id, p.property_id, p.asset_id, p.name, p.spec, p.spares_on_hand, p.replace_every_months,
       r.last_replaced, d.next_due,
       case when d.next_due is null then 'unknown'
            when d.next_due < t.today then 'overdue'
            when d.next_due <= t.today + 14 then 'due_soon'
            else 'ok' end as due_status,
       case when p.spares_on_hand is null then 'unknown'
            when p.spares_on_hand = 0 then 'out'
            when p.spares_on_hand = 1 then 'low'
            else 'ok' end as spares_status
from public.asset_parts p
join public.organizations o on o.id = p.org_id
cross join lateral (select (now() at time zone o.time_zone)::date as today) t
left join lateral (select max(x.replaced_on) as last_replaced from public.part_replacements x
                   where x.org_id = p.org_id and x.part_id = p.id) r on true
cross join lateral (select (r.last_replaced + make_interval(months => p.replace_every_months))::date as next_due) d;

-- Anyone who can see the property can log a replacement: field staff do the work.
create function public.log_part_replacement(p_part uuid, p_date date default null, p_spares_used int default 1, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_part asset_parts; v_today date; v_taken int; v_id uuid;
begin
  select * into v_part from asset_parts where id = p_part for update;
  if v_part.id is null or v_part.org_id not in (select app.orgs_with('properties', 'read')) then
    raise exception 'Not allowed to update this part';
  end if;
  select (now() at time zone time_zone)::date into v_today from organizations where id = v_part.org_id;
  if coalesce(p_date, v_today) > v_today then raise exception 'The date can''t be in the future'; end if;
  if p_spares_used is null or p_spares_used < 0 then raise exception 'Spares used can''t be negative'; end if;
  v_taken := least(coalesce(v_part.spares_on_hand, 0), p_spares_used);
  -- Runs even when nothing is taken, so the lock guard always applies.
  update asset_parts set spares_on_hand = spares_on_hand - v_taken where id = p_part;
  insert into part_replacements(org_id, part_id, replaced_on, replaced_by, spares_used, spares_taken, note)
  values (v_part.org_id, p_part, coalesce(p_date, v_today),
          (select id from memberships where org_id = v_part.org_id and user_id = auth.uid()),
          p_spares_used, v_taken, nullif(trim(p_note), ''))
  returning id into v_id;
  return v_id;
end $$;

create function public.undo_part_replacement(p_replacement uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_rep part_replacements;
begin
  select * into v_rep from part_replacements where id = p_replacement for update;
  if v_rep.id is null or v_rep.org_id not in (select app.orgs_with('properties', 'delete')) then
    raise exception 'Not allowed to undo this replacement';
  end if;
  update asset_parts set spares_on_hand = spares_on_hand + v_rep.spares_taken where id = v_rep.part_id;
  delete from part_replacements where id = p_replacement;
end $$;

------------------------------------------------------------------------------------------
-- 8. Access codes and accounts. Secret values live in the app schema, which the API can't reach.
--    They are read only through the reveal functions, and every reveal is logged.
------------------------------------------------------------------------------------------
create table public.property_access_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  kind_id uuid not null,
  notes text, -- where it is or how it works; never the code
  position int not null default 0,
  has_value boolean not null default false,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, kind_id) references public.picklist_values(org_id, id)
);
create index property_access_items_property_idx on public.property_access_items(org_id, property_id);

create table public.property_accounts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  kind_id uuid not null,
  provider text not null check (length(trim(provider)) > 0),
  account_holder text,
  phone text,
  website text check (website ~* '^https?://'),
  notes text,
  has_secrets boolean not null default false,
  created_at timestamptz not null default now(), created_by uuid,
  updated_at timestamptz not null default now(), updated_by uuid,
  unique (org_id, id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, kind_id) references public.picklist_values(org_id, id)
);
create index property_accounts_property_idx on public.property_accounts(org_id, property_id);

create table app.access_secrets (
  item_id uuid primary key references public.property_access_items(id) on delete cascade,
  value text not null
);
create table app.account_secrets (
  account_id uuid primary key references public.property_accounts(id) on delete cascade,
  account_number text, username text, password text, master_code text, security_answers text
);
alter table app.access_secrets enable row level security;  -- no policies: functions only
alter table app.account_secrets enable row level security; -- no policies: functions only
revoke all on app.access_secrets, app.account_secrets from public, anon, authenticated;

create function app.log_secret(p_org uuid, p_table text, p_id uuid, p_action text, p_detail jsonb) returns void
language sql security definer set search_path = public as $$
  insert into audit_log(org_id, table_name, record_id, action, changed_by, new_row)
  values (p_org, p_table, p_id, p_action, auth.uid(), p_detail);
$$;

create function public.set_access_code(p_item uuid, p_value text) returns void
language plpgsql security definer set search_path = public as $$
declare v_item property_access_items; v_value text := nullif(trim(p_value), '');
begin
  select * into v_item from property_access_items where id = p_item for update;
  if v_item.id is null or not app.has_special(v_item.org_id, 'view_secrets')
     or v_item.org_id not in (select app.orgs_with('properties', 'edit')) then
    raise exception 'Not allowed to change this code';
  end if;
  if v_value is not distinct from (select value from app.access_secrets where item_id = p_item) then return; end if;
  update property_access_items set has_value = v_value is not null where id = p_item; -- also runs the lock guard
  if v_value is null then
    delete from app.access_secrets where item_id = p_item;
  else
    insert into app.access_secrets(item_id, value) values (p_item, v_value)
    on conflict (item_id) do update set value = excluded.value;
  end if;
  perform app.log_secret(v_item.org_id, 'property_access_items', p_item, 'update', '{"changed":["code"]}');
end $$;

create function public.reveal_access_codes(p_property uuid) returns table (item_id uuid, value text)
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from properties where id = p_property;
  if v_org is null or not app.has_special(v_org, 'view_secrets') then raise exception 'Not allowed to view codes'; end if;
  perform app.log_secret(v_org, 'properties', p_property, 'view', '{"viewed":"access codes"}');
  return query select s.item_id, s.value from app.access_secrets s
    join property_access_items i on i.id = s.item_id where i.property_id = p_property order by i.position;
end $$;

-- p_values holds only the fields being changed, e.g. {"password":"..."}; an empty value clears the field.
create function public.set_account_secrets(p_account uuid, p_values jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_acct property_accounts; v_old jsonb; v_new jsonb; v_changed jsonb;
  v_fields constant text[] := array['account_number','username','password','master_code','security_answers'];
begin
  select * into v_acct from property_accounts where id = p_account for update;
  if v_acct.id is null or not app.has_special(v_acct.org_id, 'view_secrets')
     or v_acct.org_id not in (select app.orgs_with('properties', 'edit')) then
    raise exception 'Not allowed to change this account';
  end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' or exists (select 1 from jsonb_object_keys(p_values) k where k <> all (v_fields)) then
    raise exception 'Unknown account field';
  end if;
  select coalesce((select to_jsonb(s) - 'account_id' from app.account_secrets s where s.account_id = p_account), '{}') into v_old;
  select v_old || coalesce(jsonb_object_agg(key, nullif(trim(value), '')), '{}') into v_new from jsonb_each_text(p_values);
  select jsonb_agg(f) into v_changed from unnest(v_fields) f where v_old ->> f is distinct from v_new ->> f;
  if v_changed is null then return; end if;
  update property_accounts set has_secrets = exists (select 1 from jsonb_each_text(v_new) e where e.value is not null)
   where id = p_account; -- also runs the lock guard
  insert into app.account_secrets values (p_account, v_new ->> 'account_number', v_new ->> 'username',
      v_new ->> 'password', v_new ->> 'master_code', v_new ->> 'security_answers')
  on conflict (account_id) do update set account_number = excluded.account_number, username = excluded.username,
      password = excluded.password, master_code = excluded.master_code, security_answers = excluded.security_answers;
  perform app.log_secret(v_acct.org_id, 'property_accounts', p_account, 'update', jsonb_build_object('changed', v_changed));
end $$;

create function public.reveal_account(p_account uuid)
returns table (account_number text, username text, password text, master_code text, security_answers text)
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from property_accounts where id = p_account;
  if v_org is null or not app.has_special(v_org, 'view_secrets') then raise exception 'Not allowed to view account details'; end if;
  perform app.log_secret(v_org, 'property_accounts', p_account, 'view', '{"viewed":"account details"}');
  return query select s.account_number, s.username, s.password, s.master_code, s.security_answers
    from app.account_secrets s where s.account_id = p_account;
end $$;

------------------------------------------------------------------------------------------
-- 9. Triggers, row-level security and grants for every new table
------------------------------------------------------------------------------------------
do $$
declare t text; o text;
begin
  foreach t in array array['picklist_values','owners','vendors','contacts','properties','property_beds','property_vendors',
      'property_links','property_assets','asset_parts','part_replacements','property_access_items','property_accounts'] loop
    execute format('create trigger stamp before insert or update on public.%I for each row execute function app.stamp_row()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function app.audit_row()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  foreach t in array array['owners','vendors','properties'] loop
    execute format('create trigger guard_lock before insert or update or delete on public.%I for each row execute function app.guard_lock()', t);
  end loop;
  foreach t in array array['property_beds','property_vendors','property_links','property_assets','asset_parts',
      'property_access_items','property_accounts'] loop
    execute format('create trigger guard_lock before insert or update or delete on public.%I for each row execute function app.guard_lock(''property_id'', ''properties'')', t);
  end loop;

  -- Owners, vendors and properties follow their own rights; a property's lists follow the property's.
  foreach t in array array['owners','vendors','properties','property_beds','property_vendors','property_links',
      'property_assets','asset_parts','property_accounts'] loop
    o := case when t in ('owners','vendors') then t else 'properties' end;
    execute format('create policy read on public.%I for select to authenticated using (org_id in (select app.orgs_with(%L, ''read'')))', t, o);
    execute format('create policy edit on public.%I for update to authenticated using (org_id in (select app.orgs_with(%L, ''edit''))) with check (org_id in (select app.orgs_with(%L, ''edit'')))', t, o, o);
    if t = o then
      execute format('create policy add on public.%I for insert to authenticated with check (org_id in (select app.orgs_with(%L, ''create'')))', t, o);
      execute format('create policy remove on public.%I for delete to authenticated using (org_id in (select app.orgs_with(%L, ''delete'')))', t, o);
    else
      execute format('create policy add on public.%I for insert to authenticated with check (org_id in (select app.orgs_with(%L, ''edit'')))', t, o);
      execute format('create policy remove on public.%I for delete to authenticated using (org_id in (select app.orgs_with(%L, ''edit'')))', t, o);
    end if;
  end loop;
end $$;

create trigger check_type before insert or update on public.owners for each row execute function app.check_picklist('type_id', 'owner_type');
create trigger check_trade before insert or update on public.vendors for each row execute function app.check_picklist('trade_id', 'vendor_trade');
create trigger check_role before insert or update on public.contacts for each row execute function app.check_picklist('role_id', 'contact_role');
create trigger check_type before insert or update on public.properties for each row execute function app.check_picklist('type_id', 'property_type');
create trigger check_type before insert or update on public.property_beds for each row execute function app.check_picklist('type_id', 'bed_type');
create trigger check_kind before insert or update on public.property_access_items for each row execute function app.check_picklist('kind_id', 'access_kind');
create trigger check_kind before insert or update on public.property_accounts for each row execute function app.check_picklist('kind_id', 'account_kind');

-- Pick lists: everyone reads; people with Customize change them. A value in use can't be deleted, only retired.
create policy read on public.picklist_values for select to authenticated using (org_id in (select app.my_orgs()));
create policy add on public.picklist_values for insert to authenticated with check (app.has_special(org_id, 'customize'));
create policy edit on public.picklist_values for update to authenticated using (app.has_special(org_id, 'customize')) with check (app.has_special(org_id, 'customize'));
create policy remove on public.picklist_values for delete to authenticated using (app.has_special(org_id, 'customize'));

-- Contacts follow the owner or vendor they belong to.
create policy read on public.contacts for select to authenticated using (
  (owner_id is not null and org_id in (select app.orgs_with('owners', 'read'))) or (vendor_id is not null and org_id in (select app.orgs_with('vendors', 'read'))));
create policy add on public.contacts for insert to authenticated with check (
  (owner_id is not null and org_id in (select app.orgs_with('owners', 'edit'))) or (vendor_id is not null and org_id in (select app.orgs_with('vendors', 'edit'))));
create policy edit on public.contacts for update to authenticated using (
  (owner_id is not null and org_id in (select app.orgs_with('owners', 'edit'))) or (vendor_id is not null and org_id in (select app.orgs_with('vendors', 'edit'))))
  with check (
  (owner_id is not null and org_id in (select app.orgs_with('owners', 'edit'))) or (vendor_id is not null and org_id in (select app.orgs_with('vendors', 'edit'))));
create policy remove on public.contacts for delete to authenticated using (
  (owner_id is not null and org_id in (select app.orgs_with('owners', 'edit'))) or (vendor_id is not null and org_id in (select app.orgs_with('vendors', 'edit'))));

-- The Entry & access section, notes included, is only for people with view_secrets.
create policy read on public.property_access_items for select to authenticated using (app.has_special(org_id, 'view_secrets'));
create policy add on public.property_access_items for insert to authenticated with check (app.has_special(org_id, 'view_secrets') and org_id in (select app.orgs_with('properties', 'edit')));
create policy edit on public.property_access_items for update to authenticated using (app.has_special(org_id, 'view_secrets') and org_id in (select app.orgs_with('properties', 'edit')))
  with check (app.has_special(org_id, 'view_secrets') and org_id in (select app.orgs_with('properties', 'edit')));
create policy remove on public.property_access_items for delete to authenticated using (app.has_special(org_id, 'view_secrets') and org_id in (select app.orgs_with('properties', 'edit')));

-- Replacements: read here, write through the two functions.
create policy read on public.part_replacements for select to authenticated using (org_id in (select app.orgs_with('properties', 'read')));
revoke insert, update, delete on public.part_replacements from authenticated;

alter table public.record_locks enable row level security;
create policy read on public.record_locks for select to authenticated using (org_id in (select app.my_orgs()));
revoke all on public.record_locks from anon, authenticated;
grant select on public.record_locks to authenticated;
revoke all on public.part_status from anon, authenticated;
grant select on public.part_status to authenticated;

-- Tighten migration 1: signed-out visitors get no table rights, and nobody can empty the log.
revoke all on public.organizations, public.profiles, public.memberships, public.period_locks, public.audit_log from anon;
revoke insert, update, delete, truncate on public.audit_log, public.period_locks from authenticated;

revoke all on all functions in schema app from public, anon;
grant execute on function app.orgs_with(text, text), app.my_orgs(), app.is_record_locked(text, uuid) to authenticated;
revoke all on function app.audit_row(), app.stamp_row(), app.guard_period(), app.guard_lock(), app.check_picklist(),
  app.seed_picklists(uuid), app.default_permissions(text), app.log_secret(uuid, text, uuid, text, jsonb) from authenticated;

do $$
declare f text;
begin
  foreach f in array array['lock_record(text,uuid,text)','unlock_record(text,uuid,text)',
      'log_part_replacement(uuid,date,int,text)','undo_part_replacement(uuid)','set_access_code(uuid,text)',
      'reveal_access_codes(uuid)','set_account_secrets(uuid,jsonb)','reveal_account(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

------------------------------------------------------------------------------------------
-- 10. New companies start with pick lists and working Manager and Field roles
------------------------------------------------------------------------------------------
create or replace function public.create_organization(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_profile uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into organizations(name, created_by) values (p_name, auth.uid()) returning id into v_org;
  insert into profiles(org_id, name, is_admin, special)
    values (v_org, 'Admin', true, '{"customize":true,"close_month":true,"assign_routes":true,"company_settings":true,"lock_records":true,"view_secrets":true}')
    returning id into v_profile;
  insert into profiles(org_id, name, is_admin, permissions) values
    (v_org, 'Manager', false, app.default_permissions('Manager')),
    (v_org, 'Field', false, app.default_permissions('Field'));
  insert into memberships(org_id, user_id, profile_id, display_name)
    values (v_org, auth.uid(), v_profile, p_display_name);
  perform app.seed_picklists(v_org);
  return v_org;
end $$;
