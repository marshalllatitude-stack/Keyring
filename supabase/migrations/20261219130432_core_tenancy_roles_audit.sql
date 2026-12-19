-- Keyring platform core, migration 1: orgs, roles (profiles), memberships, audit log, period locks.
create extension if not exists pgcrypto;

create schema if not exists app;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  time_zone text not null default 'America/Denver',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

-- A profile is a role inside one org (Admin, VP, Manager, Field ...).
-- permissions: { "<object>": {"read":"all|own|none","create":bool,"edit":"all|own|none","delete":"all|own|none"} }
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  is_admin boolean not null default false,
  permissions jsonb not null default '{}'::jsonb,
  special jsonb not null default '{}'::jsonb, -- e.g. {"customize":true,"close_month":true}
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

-- A person's place in one org. One login (auth.users) can belong to several orgs.
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  display_name text not null,
  hours_per_day numeric(4,2) not null default 8,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index memberships_user_idx on public.memberships(user_id);

-- Closed periods: no writes to dated records inside a closed period.
create table public.period_locks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end date not null check (period_end >= period_start),
  closed_by uuid not null references auth.users(id),
  closed_at timestamptz not null default now(),
  reopened_by uuid references auth.users(id),
  reopened_at timestamptz,
  reopen_reason text,
  check ((reopened_at is null) or (reopen_reason is not null and length(trim(reopen_reason)) > 0))
);
create index period_locks_org_idx on public.period_locks(org_id, period_start, period_end);

-- Append-only change log for every audited table.
create table public.audit_log (
  id bigserial primary key,
  org_id uuid not null,
  table_name text not null,
  record_id uuid,
  action text not null check (action in ('insert','update','delete')),
  changed_by uuid,
  changed_at timestamptz not null default now(),
  old_row jsonb,
  new_row jsonb
);
create index audit_log_org_idx on public.audit_log(org_id, changed_at desc);
create index audit_log_record_idx on public.audit_log(record_id);

-- Helper functions (security definer so policies can use them without recursion)
create or replace function app.is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m
                 where m.org_id = p_org and m.user_id = auth.uid() and m.active);
$$;

create or replace function app.is_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m join public.profiles p on p.id = m.profile_id
                 where m.org_id = p_org and m.user_id = auth.uid() and m.active and p.is_admin);
$$;

create or replace function app.has_special(p_org uuid, p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships m join public.profiles p on p.id = m.profile_id
                 where m.org_id = p_org and m.user_id = auth.uid() and m.active
                   and (p.is_admin or coalesce((p.special ->> p_key)::boolean, false)));
$$;

create or replace function app.is_period_locked(p_org uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.period_locks l
                 where l.org_id = p_org and l.reopened_at is null
                   and p_day between l.period_start and l.period_end);
$$;

-- Generic audit trigger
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
    v_org := (to_jsonb(new) ->> 'org_id')::uuid; v_id := (to_jsonb(new) ->> 'id')::uuid;
    if tg_table_name = 'organizations' then v_org := new.id; end if;
    insert into public.audit_log(org_id, table_name, record_id, action, changed_by, old_row, new_row)
    values (v_org, tg_table_name, v_id, lower(tg_op), auth.uid(),
            case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
    return new;
  end if;
end $$;

create trigger audit_organizations after insert or update or delete on public.organizations for each row execute function app.audit_row();
create trigger audit_profiles after insert or update or delete on public.profiles for each row execute function app.audit_row();
create trigger audit_memberships after insert or update or delete on public.memberships for each row execute function app.audit_row();
create trigger audit_period_locks after insert or update or delete on public.period_locks for each row execute function app.audit_row();

-- Bootstrap: signed-in user creates a company and becomes its Admin.
create or replace function public.create_organization(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_profile uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into organizations(name, created_by) values (p_name, auth.uid()) returning id into v_org;
  insert into profiles(org_id, name, is_admin, special)
    values (v_org, 'Admin', true, '{"customize":true,"close_month":true,"assign_routes":true,"company_settings":true}')
    returning id into v_profile;
  insert into profiles(org_id, name, is_admin) values
    (v_org, 'Manager', false), (v_org, 'Field', false);
  insert into memberships(org_id, user_id, profile_id, display_name)
    values (v_org, auth.uid(), v_profile, p_display_name);
  return v_org;
end $$;
revoke all on function public.create_organization(text, text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;

-- Close and reopen periods (needs close_month).
create or replace function public.close_period(p_org uuid, p_start date, p_end date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not app.has_special(p_org, 'close_month') then raise exception 'Not allowed to close periods'; end if;
  insert into period_locks(org_id, period_start, period_end, closed_by)
    values (p_org, p_start, p_end, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create or replace function public.reopen_period(p_lock uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from period_locks where id = p_lock;
  if v_org is null or not app.has_special(v_org, 'close_month') then raise exception 'Not allowed to reopen periods'; end if;
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'A reason is required'; end if;
  update period_locks set reopened_by = auth.uid(), reopened_at = now(), reopen_reason = p_reason
   where id = p_lock and reopened_at is null;
end $$;
revoke all on function public.close_period(uuid, date, date) from public, anon;
revoke all on function public.reopen_period(uuid, text) from public, anon;
grant execute on function public.close_period(uuid, date, date) to authenticated;
grant execute on function public.reopen_period(uuid, text) to authenticated;

-- Row-level security: nothing is visible outside your own org.
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.period_locks enable row level security;
alter table public.audit_log enable row level security;

create policy org_read on public.organizations for select to authenticated using (app.is_member(id));
create policy org_update on public.organizations for update to authenticated using (app.is_admin(id)) with check (app.is_admin(id));

create policy profile_read on public.profiles for select to authenticated using (app.is_member(org_id));
create policy profile_write on public.profiles for all to authenticated using (app.is_admin(org_id)) with check (app.is_admin(org_id));

create policy member_read on public.memberships for select to authenticated using (app.is_member(org_id));
create policy member_write on public.memberships for all to authenticated using (app.is_admin(org_id)) with check (app.is_admin(org_id));

create policy lock_read on public.period_locks for select to authenticated using (app.is_member(org_id));
-- writes only through close_period / reopen_period

create policy audit_read on public.audit_log for select to authenticated using (app.is_admin(org_id));
-- no insert/update/delete policies: the log is written only by the trigger and can't be edited

revoke all on schema app from public, anon;
grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;;
