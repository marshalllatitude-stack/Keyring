-- Migration 3: Managers can see and change door codes and account logins (Decision 62).
-- An Admin can switch it off for a role by removing view_secrets.
update public.profiles set special = special || '{"view_secrets":true}'::jsonb
 where name = 'Manager' and not is_admin;

create or replace function public.create_organization(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_profile uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into organizations(name, created_by) values (p_name, auth.uid()) returning id into v_org;
  insert into profiles(org_id, name, is_admin, special)
    values (v_org, 'Admin', true, '{"customize":true,"close_month":true,"assign_routes":true,"company_settings":true,"lock_records":true,"view_secrets":true}')
    returning id into v_profile;
  insert into profiles(org_id, name, is_admin, permissions, special) values
    (v_org, 'Manager', false, app.default_permissions('Manager'), '{"view_secrets":true}'),
    (v_org, 'Field', false, app.default_permissions('Field'), '{}');
  insert into memberships(org_id, user_id, profile_id, display_name)
    values (v_org, auth.uid(), v_profile, p_display_name);
  perform app.seed_picklists(v_org);
  return v_org;
end $$;

alter function app.default_permissions(text) set search_path = '';
