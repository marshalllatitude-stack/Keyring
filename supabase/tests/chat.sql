-- Acceptance tests for migration 5 (property chat and the bell). Everything is rolled back; any failure raises an error.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/chat.sql
begin;

create schema t;
grant usage on schema t to authenticated, anon;
create function t.act(p uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p::text, true);
end $$;
create function t.ok(p_name text, p boolean) returns void language plpgsql as $$ begin
  if p is not true then raise exception 'FAILED: %', p_name; end if; end $$;
create function t.refused(p_name text, p_sql text, p_msg text) returns void language plpgsql as $$ begin
  begin execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_msg || '%' then return; end if;
    raise exception 'FAILED: % (wrong error: %)', p_name, sqlerrm;
  end;
  raise exception 'FAILED: % (was allowed)', p_name;
end $$;
grant execute on all functions in schema t to authenticated, anon;

insert into auth.users(id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a-admin@test.invalid'), ('00000000-0000-4000-8000-0000000000a2', 'a-manager@test.invalid'),
  ('00000000-0000-4000-8000-0000000000a3', 'a-field@test.invalid'), ('00000000-0000-4000-8000-0000000000b1', 'b-admin@test.invalid');

do $$
declare
  a1 uuid := '00000000-0000-4000-8000-0000000000a1'; a2 uuid := '00000000-0000-4000-8000-0000000000a2';
  a3 uuid := '00000000-0000-4000-8000-0000000000a3'; b1 uuid := '00000000-0000-4000-8000-0000000000b1';
  oa uuid; ob uuid; pa uuid; pa2 uuid; pb uuid; ma uuid; mm uuid; mf uuid; mb uuid; ast uuid; prt uuid; rep uuid;
  m1 uuid; m2 uuid; m3 uuid; m4 uuid; r1 uuid; ev uuid; c jsonb; n int; tbl text;
begin
  execute 'set local role authenticated';
  perform t.act(b1); ob := create_organization('TEST B', 'B Admin');
  insert into properties(org_id, name) values (ob, 'TEST B1') returning id into pb;
  perform t.act(a1); oa := create_organization('TEST A', 'Pat Admin');
  insert into memberships(org_id, user_id, profile_id, display_name)
    select oa, u.id, p.id, u.n from (values (a2, 'Manager', 'Sam Lee'), (a3, 'Field', 'Sam')) u(id, role, n) join profiles p on p.org_id = oa and p.name = u.role;
  select id into ma from memberships where org_id = oa and user_id = a1;
  select id into mm from memberships where org_id = oa and user_id = a2;
  select id into mf from memberships where org_id = oa and user_id = a3;
  insert into properties(org_id, name) values (oa, 'TEST 208') returning id into pa;
  insert into properties(org_id, name) values (oa, 'TEST 255') returning id into pa2;

  -- Posting, tagging, the bell
  m1 := post_message(pa, '  @Sam can you grab 2 filters?  ', null, array[mf]);
  c := property_chat(pa);
  perform t.ok('message shows trimmed, with author and tag', c #>> '{items,0,body}' = '@Sam can you grab 2 filters?' and c #>> '{items,0,author}' = 'Pat Admin'
    and c #>> '{items,0,mentions,0,label}' = 'Sam' and (c #>> '{items,0,mine}')::boolean and (c #>> '{items,0,editable}')::boolean);
  perform t.ok('my own message is not unread to me', (c ->> 'unread')::int = 0 and not exists (select 1 from chat_unread(oa)));
  perform t.refused('empty message', format('select post_message(%L, ''  '')', pa), 'Type a message');
  perform t.refused('too long', format('select post_message(%L, repeat(''x'', 5001))', pa), 'too long');
  m2 := post_message(pa, 'Nobody is tagged here', null, array[mf, mm]);
  perform t.ok('a tag needs the @name in the text', not exists (select 1 from message_mentions where message_id = m2));
  m3 := post_message(pa, '@Pat Admin note to self', null, array[ma]);
  perform t.ok('tagging yourself rings no bell', not exists (select 1 from my_notices(oa)));

  perform t.act(a3);
  perform t.ok('bell rings for the tagged person', (select count(*) = 1 from my_notices(oa) where message_id = m1 and unread and author = 'Pat Admin' and property_name = 'TEST 208'));
  perform t.ok('3 unread on 208 only', (select count(*) = 1 and max(unread) = 3 from chat_unread(oa) where property_id = pa));
  perform t.act(a2);
  perform t.ok('no bell for others, and theirs is private', not exists (select 1 from my_notices(oa)) and not exists (select 1 from notices));

  -- Field reads and posts; reply threads are one level deep
  perform t.act(a3);
  r1 := post_message(pa, 'Yes, on my way', m1);
  c := property_chat(pa);
  perform t.ok('reply sits in its thread', jsonb_array_length(c -> 'items') = 3 and c #>> '{items,0,replies,0,body}' = 'Yes, on my way');
  perform t.refused('reply to a reply', format('select post_message(%L, ''x'', %L)', pa, r1), 'thread');
  perform t.refused('reply from another property', format('select post_message(%L, ''x'', %L)', pa2, m1), 'thread');

  -- Reading
  perform mark_chat_read(pa, (property_chat(pa) ->> 'latest')::timestamptz);
  perform t.ok('opening the chat clears unread and the bell', not exists (select 1 from chat_unread(oa)) and not exists (select 1 from my_notices(oa) where unread));
  perform mark_chat_read(pa, '2020-01-01');
  perform t.ok('an older mark never moves it back', not exists (select 1 from chat_unread(oa)));
  perform t.act(a1);
  c := property_chat(pa);
  perform t.ok('new reply to an older thread is pointed out', (c ->> 'unread')::int = 1 and c #>> '{new_replies,0,id}' = m1::text and (c #>> '{new_replies,0,count}')::int = 1);
  perform t.ok('someone else''s reading position is hidden', not exists (select 1 from chat_reads));

  -- Editing
  perform edit_message(m1, '@Sam Lee can you grab 3 filters?', array[mm]);
  perform t.ok('retagging moves the bell', (select array_agg(member_id) = array[mm] from message_mentions where message_id = m1));
  c := property_chat(pa);
  perform t.ok('marked as edited', (c #>> '{items,0,edited}')::boolean);
  perform t.ok('old text is in the change log', exists (select 1 from audit_log where record_id = m1 and action = 'update' and old_row ->> 'body' like '%grab 2%'));
  perform t.ok('new messages aren''t copied to the change log', not exists (select 1 from audit_log where table_name = 'property_messages' and action = 'insert'));
  perform t.refused('admin edits someone else''s', format('select edit_message(%L, ''x'')', r1), 'your own');
  perform t.act(a3); perform t.ok('untagged person''s bell is gone', not exists (select 1 from my_notices(oa)));
  perform t.act(a2); perform t.ok('newly tagged person''s bell rings', (select count(*) = 1 from my_notices(oa) where unread));
  perform mark_notices_read(oa); perform t.ok('mark all read', not exists (select 1 from my_notices(oa) where unread));
  execute 'reset role'; update property_messages set created_at = created_at - interval '16 minutes' where id = m1; execute 'set local role authenticated';
  perform t.act(a1);
  perform t.refused('edit after 15 minutes', format('select edit_message(%L, ''x'')', m1), '15 minutes');
  perform t.ok('and the button is gone', not (property_chat(pa) #>> '{items,0,editable}')::boolean);

  -- Pins
  m4 := post_message(pa, 'Fourth');
  perform pin_message(m1, true); perform pin_message(m2, true); perform pin_message(m3, true); perform pin_message(m3, true);
  perform t.refused('a fourth pin', format('select pin_message(%L, true)', m4), '3 pins');
  perform t.refused('pin a reply', format('select pin_message(%L, true)', r1), 'first message');
  perform pin_message(m2, false);
  perform t.act(a2); perform pin_message(m4, true);
  perform t.ok('manager pins, 3 showing', jsonb_array_length(property_chat(pa) -> 'pins') = 3);
  perform t.act(a3); perform t.refused('field pins', format('select pin_message(%L, false)', m4), 'Not allowed');

  -- Events, on a locked property too
  perform t.act(a1);
  insert into property_assets(org_id, property_id, name) values (oa, pa2, 'Furnace') returning id into ast;
  insert into asset_parts(org_id, property_id, asset_id, name, spares_on_hand) values (oa, pa2, ast, 'Air filter', 3) returning id into prt;
  rep := log_part_replacement(prt); perform log_part_replacement(prt, '2026-10-19', 1); perform undo_part_replacement(rep);
  perform lock_record('properties', pa2, 'TEST sale');
  perform t.ok('chat stays open on a locked property', post_message(pa2, 'Why is this locked?') is not null);
  perform unlock_record('properties', pa2, 'TEST done');
  c := property_chat(pa2, 'events');
  perform t.ok('events read right', (select array_agg(i ->> 'body' order by o) from jsonb_array_elements(c -> 'items') with ordinality x(i, o))[1:2]
      = array['Air filter (Furnace) replaced. 2 spares left', 'Air filter (Furnace) replaced on Oct 19, 2026. 1 spare left']
    and c #>> '{items,2,kind}' = 'replacement_undone' and c #>> '{items,3,body}' = 'Property locked: TEST sale'
    and c #>> '{items,4,body}' = 'Property unlocked: TEST done' and c #>> '{items,0,actor}' = 'Pat Admin' and jsonb_array_length(c -> 'items') = 5);
  perform t.ok('filters', jsonb_array_length(property_chat(pa2, 'messages') -> 'items') = 1 and jsonb_array_length(property_chat(pa2) -> 'items') = 6);
  c := property_chat(pa2, 'all', 2);
  perform t.ok('newest 2, and says there is more', jsonb_array_length(c -> 'items') = 2 and (c ->> 'more')::boolean and c #>> '{items,1,kind}' = 'property_unlocked');
  c := property_chat(pa, 'all', 1, r1);
  perform t.ok('a link to a reply loads back to its thread', c #>> '{items,0,id}' = m1::text);
  delete from property_assets where id = ast;
  perform t.ok('deleting an appliance posts no false undo', jsonb_array_length(property_chat(pa2, 'events') -> 'items') = 5);

  -- Deleting (B-41)
  select id into ev from property_events where property_id = pa2 limit 1;
  foreach tbl in array array[a2::text, a3::text] loop
    perform t.act(tbl::uuid);
    perform t.refused('only admins delete messages', format('select delete_message(%L)', m1), 'Only an Admin');
    perform t.refused('only admins delete events', format('select delete_event(%L)', ev), 'Only an Admin');
  end loop;
  perform t.act(a1);
  perform delete_event(ev); perform delete_message(m1);
  perform t.ok('thread and its tags are gone', not exists (select 1 from property_messages where id in (m1, r1)) and not exists (select 1 from message_mentions where message_id = m1));
  perform t.ok('all three deletes are logged', (select count(*) = 3 from audit_log where record_id in (ev, m1, r1) and action = 'delete' and changed_by = a1));

  -- The functions are the only way to write
  foreach tbl in array array['property_messages','message_mentions','property_events','chat_reads','notices'] loop
    perform t.refused('direct insert into ' || tbl, format('insert into %I default values', tbl), 'permission denied');
    perform t.refused('direct delete from ' || tbl, format('delete from %I', tbl), 'permission denied');
    perform t.refused('direct update of ' || tbl, format('update %I set org_id = org_id', tbl), 'permission denied');
  end loop;
  perform t.refused('posting a fake event', format('select app.post_event(%L, %L, ''property_locked'', ''x'')', oa, pa), 'permission denied');

  -- The @ list
  perform t.ok('people list has names and emails', (select count(*) = 3 and bool_and(email like '%@test.invalid') from chat_people(oa)));

  -- The other company sees and touches nothing
  perform t.act(b1);
  foreach tbl in array array['property_messages','message_mentions','property_events','chat_reads','notices'] loop
    execute format('select count(*) from %I where org_id = %L', tbl, oa) into n; perform t.ok('other company reads ' || tbl, n = 0);
  end loop;
  perform t.ok('no chat, people or unread', property_chat(pa) is null and not exists (select 1 from chat_people(oa)) and not exists (select 1 from chat_unread(oa)));
  perform t.refused('posts in A', format('select post_message(%L, ''x'')', pa), 'Not allowed');
  perform t.refused('replies to A from B', format('select post_message(%L, ''x'', %L)', pb, m3), 'thread');
  perform t.refused('pins in A', format('select pin_message(%L, false)', m3), 'Not allowed');
  perform t.refused('deletes in A', format('select delete_message(%L)', m3), 'Only an Admin');
  perform mark_chat_read(pa, now());
  select id into mb from memberships where org_id = ob;
  m2 := post_message(pb, '@Sam hello', null, array[mf]);
  perform t.ok('can''t tag someone in another company', not exists (select 1 from message_mentions where message_id = m2));

  -- Without the right to see properties, or once deactivated, there is no chat
  execute 'reset role'; update profiles set permissions = jsonb_set(permissions, '{properties,read}', '"none"') where org_id = oa and name = 'Field'; execute 'set local role authenticated';
  perform t.act(a3);
  perform t.ok('no property right, no chat', property_chat(pa) is null and not exists (select 1 from property_messages) and not exists (select 1 from chat_people(oa)));
  perform t.refused('nor posting', format('select post_message(%L, ''x'')', pa), 'Not allowed');
  perform t.act(a1); perform t.ok('and can''t be tagged', not exists (select 1 from chat_people(oa) where id = mf));
  update memberships set active = false where id = mm;
  perform t.act(a2); perform t.refused('deactivated', format('select post_message(%L, ''x'')', pa), 'Not allowed');

  -- Deleting a property takes its chat with it
  perform t.act(a1); delete from properties where id = pa;
  execute 'reset role';
  perform t.ok('chat gone', not exists (select 1 from property_messages where property_id = pa) and not exists (select 1 from chat_reads where property_id = pa));

  execute 'set local role anon';
  perform t.refused('signed-out visitor reads', 'select 1 from public.property_messages', 'permission denied');
  perform t.refused('signed-out visitor posts', format('select public.post_message(%L, ''x'')', pa), 'permission denied');
  execute 'reset role';
end $$;
select 'all chat tests passed' as result;
rollback;
