-- Acceptance tests for migrations 2 and 3. Everything is rolled back; any failure raises an error.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/properties.sql
begin;

create schema t;
grant usage on schema t to authenticated, anon;
create function t.act(p uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;
create function t.ok(p_name text, p boolean) returns void language plpgsql as $$ begin
  if p is not true then raise exception 'FAILED: %', p_name; end if; end $$;
-- The statement must fail with this message, or (p_msg null) change zero rows.
create function t.refused(p_name text, p_sql text, p_msg text default null) returns void language plpgsql as $$
declare n int; begin
  begin execute p_sql; get diagnostics n = row_count;
  exception when others then
    if p_msg is null or sqlerrm ilike '%' || p_msg || '%' then return; end if;
    raise exception 'FAILED: % (wrong error: %)', p_name, sqlerrm;
  end;
  if p_msg is null and n = 0 then return; end if;
  raise exception 'FAILED: % (was allowed, % rows)', p_name, n;
end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a-admin@test.invalid'), ('00000000-0000-4000-8000-0000000000a2', 'a-manager@test.invalid'),
  ('00000000-0000-4000-8000-0000000000a3', 'a-field@test.invalid'), ('00000000-0000-4000-8000-0000000000b1', 'b-admin@test.invalid');

create table t.dated (id uuid primary key default gen_random_uuid(), org_id uuid, work_date date, note text, status text);
grant all on t.dated to authenticated;
create trigger guard_period before insert or update or delete on t.dated for each row execute function app.guard_period('work_date', 'status');

do $$
declare
  a1 uuid := '00000000-0000-4000-8000-0000000000a1'; a2 uuid := '00000000-0000-4000-8000-0000000000a2';
  a3 uuid := '00000000-0000-4000-8000-0000000000a3'; b1 uuid := '00000000-0000-4000-8000-0000000000b1';
  oa uuid; ob uuid; pa uuid; pb uuid; ow uuid; ve uuid; ast uuid; prt uuid; wat uuid; rep uuid; itm uuid; acc uuid; lnk uuid; d uuid; r record; n int; pl uuid; tbl text;
  function_today date;
begin
  execute 'set local role authenticated';
  perform t.act(b1); ob := create_organization('TEST B', 'B Admin');
  perform t.act(a1); oa := create_organization('TEST A', 'A Admin');
  insert into memberships(org_id, user_id, profile_id, display_name)
    select oa, u.id, p.id, u.n from (values (a2, 'Manager'), (a3, 'Field')) u(id, n) join profiles p on p.org_id = oa and p.name = u.n;
  select (now() at time zone 'America/Denver')::date into function_today;

  perform t.ok('new org gets 7 pick lists', (select count(distinct list) = 7 from picklist_values where org_id = oa));

  -- Records
  insert into owners(org_id, name) values (oa, 'TEST Owner') returning id into ow;
  insert into contacts(org_id, owner_id, name, phone) values (oa, ow, 'TEST Person', '406-000-0000');
  insert into vendors(org_id, name, trade_id) select oa, 'TEST Ace', id from picklist_values where org_id = oa and label = 'HVAC / Heating' returning id into ve;
  insert into properties(org_id, name, owner_id, bedrooms, bathrooms, sleeps, lead_id)
    select oa, 'TEST 208', ow, 2, 2.5, 6, id from memberships where user_id = a1 and org_id = oa returning id into pa;
  insert into property_vendors(org_id, property_id, vendor_id) values (oa, pa, ve);
  insert into property_links(org_id, property_id, label, url) values (oa, pa, 'Drive', 'https://example.com') returning id into lnk;
  insert into property_assets(org_id, property_id, name) values (oa, pa, 'Furnace') returning id into ast;
  insert into asset_parts(org_id, property_id, asset_id, name, spares_on_hand, replace_every_months) values (oa, pa, ast, 'HVAC air filter', 3, 3) returning id into prt;
  insert into asset_parts(org_id, property_id, asset_id, name, spares_on_hand, replace_every_months) values (oa, pa, ast, 'Water filter', null, 6) returning id into wat;
  insert into property_access_items(org_id, property_id, kind_id) select oa, pa, id from picklist_values where org_id = oa and label = 'Door keypad' returning id into itm;
  insert into property_accounts(org_id, property_id, kind_id, provider) select oa, pa, id, 'TEST Spectrum' from picklist_values where org_id = oa and label = 'Internet / TV' returning id into acc;
  perform t.ok('stamps', (select created_by = a1 and updated_by = a1 from properties where id = pa));

  -- Data rules
  perform t.refused('duplicate vendor', format('insert into vendors(org_id,name) values (%L, ''test ace'')', oa), 'vendors_name_idx');
  perform t.refused('2.3 baths', format('update properties set bathrooms = 2.3 where id = %L', pa), 'check');
  perform t.refused('javascript link', format('insert into property_links(org_id,property_id,label,url) values (%L,%L,''x'',''javascript:alert(1)'')', oa, pa), 'check');
  select id into pl from picklist_values where org_id = oa and label = 'King';
  perform t.refused('value from the wrong list', format('update vendors set trade_id = %L where id = %L', pl, ve), 'vendor trade list');
  perform t.refused('owner with a property can''t be deleted', format('delete from owners where id = %L', ow), 'foreign key');
  perform t.refused('pick value in use can''t be deleted', format('delete from picklist_values where org_id = %L and label = ''HVAC / Heating''', oa), 'foreign key');
  perform t.refused('contact needs one parent', format('insert into contacts(org_id,name) values (%L,''x'')', oa));

  -- Parts (PH3 tests 1-3)
  rep := log_part_replacement(prt, '2026-10-19', 0, null);
  select * into r from part_status where part_id = prt;
  perform t.ok('next due Jan 19, 2027', r.last_replaced = '2026-10-19' and r.next_due = '2027-01-19' and r.spares_on_hand = 3);
  perform log_part_replacement(wat, '2026-10-19', 1, null);
  select * into r from part_status where part_id = wat;
  perform t.ok('next due Apr 19, 2027; uncounted spares stay unknown', r.next_due = '2027-04-19' and r.spares_on_hand is null and r.spares_status = 'unknown');
  rep := log_part_replacement(prt);
  select * into r from part_status where part_id = prt;
  perform t.ok('replaced today: 3 to 2 spares', r.spares_on_hand = 2 and r.last_replaced = function_today and r.next_due = (function_today + interval '3 months')::date);
  perform undo_part_replacement(rep);
  select * into r from part_status where part_id = prt;
  perform t.ok('undo restores 3 spares and Jan 19', r.spares_on_hand = 3 and r.next_due = '2027-01-19');
  update asset_parts set spares_on_hand = 1 where id = prt;
  rep := log_part_replacement(prt, null, 2); perform t.ok('never below 0', (select spares_on_hand = 0 from asset_parts where id = prt));
  perform undo_part_replacement(rep); perform t.ok('undo gives back 1, not 2', (select spares_on_hand = 1 from asset_parts where id = prt));
  perform t.refused('future date', format('select log_part_replacement(%L, %L)', prt, function_today + 1), 'future');
  update asset_parts set replace_every_months = null where id = wat;
  perform t.ok('no interval, no due date', (select next_due is null and due_status = 'unknown' from part_status where part_id = wat));

  -- Secrets
  perform set_access_code(itm, 'TESTCODE-1'); perform set_access_code(itm, 'TESTCODE-2');
  perform set_account_secrets(acc, '{"account_number":"TESTNUM-0","password":"TESTPASS-1"}');
  perform set_account_secrets(acc, '{"password":"TESTPASS-2"}');
  perform t.ok('reveal code', (select value = 'TESTCODE-2' from reveal_access_codes(pa)));
  select * into r from reveal_account(acc);
  perform t.ok('reveal account keeps the other fields', r.password = 'TESTPASS-2' and r.account_number = 'TESTNUM-0');
  perform t.refused('unknown secret field', format('select set_account_secrets(%L, ''{"ssn":"1"}'')', acc), 'Unknown');
  perform t.ok('no secret in the change log', not exists (select 1 from audit_log where org_id = oa and (coalesce(old_row::text,'') || coalesce(new_row::text,'')) ~ 'TESTCODE|TESTPASS|TESTNUM'));
  perform t.ok('log says password changed', exists (select 1 from audit_log where record_id = acc and new_row = '{"changed":["password"]}'));
  perform t.ok('both reveals logged', (select count(*) = 2 from audit_log where org_id = oa and action = 'view' and changed_by = a1));
  perform t.refused('no direct read of codes', 'select * from app.access_secrets', 'permission denied');
  perform t.refused('no direct read of account secrets', 'select * from app.account_secrets', 'permission denied');
  perform t.refused('log can''t be edited', 'delete from audit_log', 'permission denied');
  n := (select count(*) from audit_log where org_id = oa);
  update properties set name = name where id = pa;
  perform t.ok('an empty save isn''t logged', n = (select count(*) from audit_log where org_id = oa));

  -- Record locks
  perform lock_record('properties', pa, 'TEST freeze');
  perform t.refused('locked property', format('update properties set sleeps = 7 where id = %L', pa), 'locked');
  perform t.refused('its links', format('update property_links set label = ''x'' where id = %L', lnk), 'locked');
  perform t.refused('its codes', format('select set_access_code(%L, ''x'')', itm), 'locked');
  perform t.refused('its account secrets', format('select set_account_secrets(%L, ''{"password":"x"}'')', acc), 'locked');
  perform t.refused('its parts', format('select log_part_replacement(%L)', prt), 'locked');
  perform t.refused('delete', format('delete from properties where id = %L', pa), 'locked');
  perform t.refused('new link', format('insert into property_links(org_id,property_id,label,url) values (%L,%L,''x'',''https://x.y'')', oa, pa), 'locked');
  perform t.refused('unlock needs a reason', format('select unlock_record(''properties'', %L, '' '')', pa), 'reason');
  perform t.refused('can''t lock other tables', format('select lock_record(''organizations'', %L, ''x'')', oa), 'can''t be locked');
  perform unlock_record('properties', pa, 'TEST done');
  update properties set sleeps = 7 where id = pa;
  perform t.ok('unlocked again', (select sleeps = 7 from properties where id = pa));

  -- Closed months
  insert into t.dated(org_id, work_date, note) values (oa, '2026-09-15', 'x') returning id into d;
  perform close_period(oa, '2026-09-01', '2026-09-30');
  perform t.refused('add in a closed month', format('insert into t.dated(org_id,work_date) values (%L,''2026-09-30'')', oa), 'September 2026 is closed');
  perform t.refused('edit in a closed month', format('update t.dated set note = ''y'' where id = %L', d), 'September 2026 is closed');
  perform t.refused('move out of a closed month', format('update t.dated set work_date = ''2026-10-01'' where id = %L', d), 'closed');
  perform t.refused('delete in a closed month', format('delete from t.dated where id = %L', d), 'closed');
  update t.dated set status = 'paid' where id = d;
  insert into t.dated(org_id, work_date) values (oa, '2026-10-01');
  perform reopen_period((select id from period_locks where org_id = oa), 'TEST');
  update t.dated set note = 'y' where id = d;

  -- Manager: edits and sees codes (unless an Admin switches that off); no deletes or locks
  perform t.act(a2);
  update properties set levels = 2 where id = pa;
  perform t.ok('manager edits', (select levels = 2 from properties where id = pa));
  perform t.refused('manager deletes property', format('delete from properties where id = %L', pa));
  perform t.ok('manager sees and changes codes', (select value = 'TESTCODE-2' from reveal_access_codes(pa)));
  perform set_access_code(itm, 'TESTCODE-3');
  perform t.ok('manager sees account logins', (select password = 'TESTPASS-2' from reveal_account(acc)));
  execute 'reset role'; update profiles set special = special - 'view_secrets' where org_id = oa and name = 'Manager'; execute 'set local role authenticated';
  perform t.ok('switched off: no access items', not exists (select 1 from property_access_items));
  perform t.refused('switched off: no codes', format('select * from reveal_access_codes(%L)', pa), 'Not allowed');
  perform t.refused('switched off: no account logins', format('select * from reveal_account(%L)', acc), 'Not allowed');
  perform t.refused('manager locks', format('select lock_record(''properties'', %L, ''x'')', pa), 'Not allowed');
  perform t.refused('manager changes roles', 'update profiles set is_admin = true');

  -- Field: sees the property, logs replacements, nothing else (PH3 test 5, PH4 test 3)
  perform t.act(a3);
  perform t.ok('field sees property, parts, vendors, account card', (select count(*) = 1 from properties) and (select count(*) = 2 from part_status)
    and (select count(*) = 1 from vendors) and (select count(*) = 1 from property_accounts));
  perform t.ok('field sees no owners, contacts or codes', not exists (select 1 from owners) and not exists (select 1 from contacts where owner_id is not null)
    and not exists (select 1 from property_access_items));
  rep := log_part_replacement(prt);
  perform t.ok('field replacement is in their name', (select m.user_id = a3 from part_replacements x join memberships m on m.id = x.replaced_by where x.id = rep));
  perform t.refused('field undoes it', format('select undo_part_replacement(%L)', rep), 'Not allowed');
  perform t.refused('field writes replacements directly', format('insert into part_replacements(org_id,part_id,replaced_on) values (%L,%L,''2026-01-01'')', oa, prt), 'permission denied');
  foreach tbl in array array['properties','property_links','property_assets','asset_parts','property_accounts','vendors','property_vendors'] loop
    perform t.refused('field edits ' || tbl, format('update %I set updated_at = now()', tbl));
    perform t.refused('field deletes ' || tbl, format('delete from %I', tbl));
  end loop;
  perform t.refused('field adds property', format('insert into properties(org_id,name) values (%L,''x'')', oa), 'row-level security');
  perform t.refused('field reveals codes', format('select * from reveal_access_codes(%L)', pa), 'Not allowed');
  perform t.refused('field reveals account', format('select * from reveal_account(%L)', acc), 'Not allowed');

  -- The other company sees and touches nothing
  perform t.act(b1);
  foreach tbl in array array['owners','contacts','vendors','properties','property_beds','property_vendors','property_links','property_assets','asset_parts',
      'part_replacements','part_status','property_access_items','property_accounts','record_locks','picklist_values','audit_log'] loop
    execute format('select count(*) from %I where org_id = %L', tbl, oa) into n;
    perform t.ok('other company reads ' || tbl, n = 0);
  end loop;
  insert into properties(org_id, name) values (ob, 'TEST B1') returning id into pb;
  perform t.refused('links to A''s owner', format('update properties set owner_id = %L where id = %L', ow, pb), 'foreign key');
  perform t.refused('adds a vendor of A', format('insert into property_vendors(org_id,property_id,vendor_id) values (%L,%L,%L)', ob, pb, ve), 'foreign key');
  perform t.refused('writes into A', format('insert into properties(org_id,name) values (%L,''x'')', oa), 'row-level security');
  perform t.refused('moves a record to A', format('update properties set org_id = %L where id = %L', oa, pb));
  perform t.refused('reveals A''s codes', format('select * from reveal_access_codes(%L)', pa), 'Not allowed');
  perform t.refused('reveals A''s account', format('select * from reveal_account(%L)', acc), 'Not allowed');
  perform t.refused('sets A''s code', format('select set_access_code(%L, ''x'')', itm), 'Not allowed');
  perform t.refused('logs on A''s part', format('select log_part_replacement(%L)', prt), 'Not allowed');
  perform t.refused('locks A''s property', format('select lock_record(''properties'', %L, ''x'')', pa), 'Not allowed');
  perform t.refused('uses A''s role', format('update memberships set profile_id = (select id from profiles where org_id = %L limit 1)', oa));

  -- A deactivated person loses everything
  perform t.act(a1); update memberships set active = false where user_id = a3;
  perform t.act(a3); perform t.ok('inactive sees nothing', not exists (select 1 from properties));

  -- Deleting a property takes its secrets with it
  perform t.act(a1); delete from properties where id = pa;
  execute 'reset role';
  perform t.ok('secrets gone', not exists (select 1 from app.access_secrets where item_id = itm) and not exists (select 1 from app.account_secrets where account_id = acc));

  -- Signed-out visitors
  execute 'set local role anon';
  perform t.refused('anon reads properties', 'select 1 from public.properties', 'permission denied');
  execute 'reset role';
end $$;
select 'all property tests passed' as result;
rollback;
