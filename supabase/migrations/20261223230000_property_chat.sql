-- Keyring platform core, migration 5: property chat and the bell.
-- Modeled on Base44 prompt PH2, without photos (needs file storage) and Make task (needs tasks).
-- Messages are what people write; events are what Keyring writes. They are separate tables shown in one feed.
-- A property lock does not cover chat: people may need to discuss why it's locked.
-- People read these tables directly (row-level security) and write only through the functions below.

------------------------------------------------------------------------------------------
-- 1. Tables
------------------------------------------------------------------------------------------
create table public.property_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  reply_to uuid, -- the first message of the thread; threads are one level deep
  author_id uuid,
  body text not null check (length(trim(body)) > 0 and length(body) <= 5000),
  created_at timestamptz not null default clock_timestamp(),
  edited_at timestamptz,
  pinned_at timestamptz,
  pinned_by uuid,
  check (reply_to is null or pinned_at is null),
  unique (org_id, id),
  unique (org_id, property_id, id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, property_id, reply_to) references public.property_messages(org_id, property_id, id) on delete cascade,
  foreign key (org_id, author_id) references public.memberships(org_id, id) on delete set null (author_id)
);
create index property_messages_feed_idx on public.property_messages(org_id, property_id, created_at desc);
create index property_messages_thread_idx on public.property_messages(org_id, property_id, reply_to) where reply_to is not null;
create index property_messages_author_idx on public.property_messages(org_id, author_id);

create table public.message_mentions (
  org_id uuid not null references public.organizations(id) on delete cascade,
  message_id uuid not null,
  member_id uuid not null,
  label text not null, -- the name as typed, so it stays highlighted after a rename
  primary key (message_id, member_id),
  foreign key (org_id, message_id) references public.property_messages(org_id, id) on delete cascade,
  foreign key (org_id, member_id) references public.memberships(org_id, id) on delete cascade
);
create index message_mentions_member_idx on public.message_mentions(org_id, member_id);

create table public.property_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  kind text not null check (kind in ('part_replaced', 'replacement_undone', 'property_locked', 'property_unlocked')),
  body text not null,
  actor_id uuid,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, actor_id) references public.memberships(org_id, id) on delete set null (actor_id)
);
create index property_events_feed_idx on public.property_events(org_id, property_id, created_at desc);
create index property_events_actor_idx on public.property_events(org_id, actor_id);

-- How far each person has read in each property's chat.
create table public.chat_reads (
  org_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null,
  member_id uuid not null,
  read_through timestamptz not null,
  primary key (member_id, property_id),
  foreign key (org_id, property_id) references public.properties(org_id, id) on delete cascade,
  foreign key (org_id, member_id) references public.memberships(org_id, id) on delete cascade
);
create index chat_reads_property_idx on public.chat_reads(org_id, property_id);

-- The bell. Mentions only for now; tasks will add their own kinds.
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  member_id uuid not null,
  kind text not null check (kind in ('mention')),
  message_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  unique (message_id, member_id, kind),
  foreign key (org_id, message_id) references public.property_messages(org_id, id) on delete cascade,
  foreign key (org_id, member_id) references public.memberships(org_id, id) on delete cascade
);
create index notices_member_idx on public.notices(org_id, member_id, created_at desc);

------------------------------------------------------------------------------------------
-- 2. Who sees what
------------------------------------------------------------------------------------------
create function app.my_membership(p_org uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from memberships where org_id = p_org and user_id = auth.uid() and active;
$$;

create function app.my_memberships() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from memberships where user_id = auth.uid() and active;
$$;

do $$
declare t text;
begin
  foreach t in array array['property_messages','message_mentions','property_events','chat_reads','notices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  -- Chat follows the property: whoever can see it can read its chat.
  foreach t in array array['property_messages','message_mentions','property_events'] loop
    execute format('create policy read on public.%I for select to authenticated using (org_id in (select app.orgs_with(''properties'', ''read'')))', t);
  end loop;
  -- Your own reading position and your own bell, nobody else's.
  foreach t in array array['chat_reads','notices'] loop
    execute format('create policy read on public.%I for select to authenticated using (member_id in (select app.my_memberships()) and org_id in (select app.orgs_with(''properties'', ''read'')))', t);
  end loop;
end $$;

-- The change log keeps the old text of edited and deleted messages. New messages aren't copied into it.
create trigger audit after update or delete on public.property_messages for each row execute function app.audit_row();
create trigger audit after delete on public.property_events for each row execute function app.audit_row();

------------------------------------------------------------------------------------------
-- 3. Writing messages
------------------------------------------------------------------------------------------

-- People who can be tagged on this company's properties.
create function public.chat_people(p_org uuid)
returns table (id uuid, name text, email text)
language sql stable security definer set search_path = public as $$
  select m.id, m.display_name, u.email::text
  from memberships m
  join profiles p on p.id = m.profile_id and p.org_id = m.org_id
  join auth.users u on u.id = m.user_id
  where m.org_id = p_org and m.active
    and (p.is_admin or p.permissions -> 'properties' ->> 'read' = 'all')
    and p_org in (select app.orgs_with('properties', 'read'))
  order by lower(m.display_name), m.id;
$$;

-- Makes a message's tags match p_people, and rings the bell only for people newly tagged.
-- Someone counts as tagged only if their @name is really in the text.
create function app.set_mentions(p_message uuid, p_people uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare v_msg property_messages; v_ids uuid[];
begin
  select * into v_msg from property_messages where id = p_message;
  select coalesce(array_agg(c.id), '{}') into v_ids from chat_people(v_msg.org_id) c
   where c.id = any (p_people) and position('@' || c.name in v_msg.body) > 0;

  delete from notices where message_id = p_message and member_id <> all (v_ids);
  delete from message_mentions where message_id = p_message and member_id <> all (v_ids);
  insert into message_mentions(org_id, message_id, member_id, label)
    select v_msg.org_id, p_message, m.id, m.display_name from memberships m where m.id = any (v_ids)
    on conflict (message_id, member_id) do update set label = excluded.label;
  insert into notices(org_id, member_id, kind, message_id)
    select v_msg.org_id, x, 'mention', p_message from unnest(v_ids) x where x is distinct from v_msg.author_id
    on conflict (message_id, member_id, kind) do nothing;
end $$;

create function public.post_message(p_property uuid, p_body text, p_reply_to uuid default null, p_mentions uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  select org_id into v_org from properties where id = p_property;
  if v_org is null or v_org not in (select app.orgs_with('properties', 'read')) then
    raise exception 'Not allowed to post in this chat';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Type a message first'; end if;
  if length(trim(p_body)) > 5000 then raise exception 'That message is too long. Keep it under 5,000 characters.'; end if;
  if p_reply_to is not null and not exists (
       select 1 from property_messages where id = p_reply_to and property_id = p_property and reply_to is null) then
    raise exception 'That thread isn''t there anymore';
  end if;
  insert into property_messages(org_id, property_id, reply_to, author_id, body)
    values (v_org, p_property, p_reply_to, app.my_membership(v_org), trim(p_body)) returning id into v_id;
  perform app.set_mentions(v_id, p_mentions);
  return v_id;
end $$;

-- Authors can fix their own message for 15 minutes.
create function public.edit_message(p_message uuid, p_body text, p_mentions uuid[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare v_msg property_messages;
begin
  select * into v_msg from property_messages where id = p_message for update;
  if v_msg.id is null or v_msg.org_id not in (select app.orgs_with('properties', 'read'))
     or v_msg.author_id is distinct from app.my_membership(v_msg.org_id) then
    raise exception 'You can only edit your own messages';
  end if;
  if v_msg.created_at < now() - interval '15 minutes' then
    raise exception 'Messages can be edited for 15 minutes after they''re posted';
  end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Type a message first'; end if;
  if length(trim(p_body)) > 5000 then raise exception 'That message is too long. Keep it under 5,000 characters.'; end if;
  if trim(p_body) <> v_msg.body then
    update property_messages set body = trim(p_body), edited_at = clock_timestamp() where id = p_message;
  end if;
  perform app.set_mentions(p_message, p_mentions);
end $$;

-- Admins only. Deleting the first message of a thread takes its replies with it. The change log keeps the text.
create function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from property_messages where id = p_message;
  if v_org is null or not app.is_admin(v_org) then raise exception 'Only an Admin can delete messages'; end if;
  delete from property_messages where id = p_message;
end $$;

create function public.delete_event(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from property_events where id = p_event;
  if v_org is null or not app.is_admin(v_org) then raise exception 'Only an Admin can delete events'; end if;
  delete from property_events where id = p_event;
end $$;

-- People who can edit the property can pin, up to 3 per property.
create function public.pin_message(p_message uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_msg property_messages;
begin
  select * into v_msg from property_messages where id = p_message;
  if v_msg.id is null or v_msg.org_id not in (select app.orgs_with('properties', 'edit')) then
    raise exception 'Not allowed to pin messages';
  end if;
  if v_msg.reply_to is not null then raise exception 'Only the first message of a thread can be pinned'; end if;
  perform 1 from properties where id = v_msg.property_id for no key update; -- two people pinning at once can't pass the limit
  if p_pinned and (select count(*) from property_messages
                   where property_id = v_msg.property_id and pinned_at is not null and id <> p_message) >= 3 then
    raise exception 'A property can have 3 pins. Unpin one first.';
  end if;
  update property_messages
     set pinned_at = case when p_pinned then clock_timestamp() end, pinned_by = case when p_pinned then auth.uid() end
   where id = p_message and (pinned_at is not null) <> p_pinned;
end $$;

------------------------------------------------------------------------------------------
-- 4. Reading: the feed, unread counts, the bell
------------------------------------------------------------------------------------------

-- One property's chat, newest p_limit items, oldest first. p_include stretches it back to a linked message.
create function public.property_chat(p_property uuid, p_show text default 'all', p_limit int default 50, p_include uuid default null)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v_org uuid; v_me uuid; v_limit int := least(greatest(coalesce(p_limit, 50), 1), 1000);
  v_from timestamptz; v_read timestamptz; v_items jsonb; v_found int;
begin
  select org_id into v_org from properties where id = p_property;
  if v_org is null then return null; end if;
  v_me := app.my_membership(v_org);
  select coalesce((select read_through from chat_reads where property_id = p_property and member_id = v_me),
                  (select created_at from memberships where id = v_me)) into v_read;
  if p_include is not null then
    select r.created_at into v_from from property_messages m join property_messages r on r.id = coalesce(m.reply_to, m.id)
     where m.id = p_include and m.property_id = p_property;
  end if;

  with feed as (
    select id, created_at, true as is_message from property_messages
     where org_id = v_org and property_id = p_property and reply_to is null and p_show <> 'events'
    union all
    select id, created_at, false from property_events
     where org_id = v_org and property_id = p_property and p_show <> 'messages'
  ), picked as (
    select *, row_number() over (order by created_at desc, id) as n from feed
  ), shown as (
    select * from picked where n <= v_limit or created_at >= v_from
  )
  select (select count(*) from feed),
         (select jsonb_agg(case when s.is_message then app.message_json(s.id, v_me) else (
             select jsonb_build_object('type', 'event', 'id', e.id, 'kind', e.kind, 'body', e.body, 'created_at', e.created_at,
                                       'actor', (select display_name from memberships where id = e.actor_id))
             from property_events e where e.id = s.id) end order by s.created_at, s.id desc) from shown s)
    into v_found, v_items;

  return jsonb_build_object(
    'items', coalesce(v_items, '[]'),
    'more', v_found > coalesce(jsonb_array_length(v_items), 0),
    'pins', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'author', a.display_name) order by m.pinned_at)
                      from property_messages m left join memberships a on a.id = m.author_id
                      where m.org_id = v_org and m.property_id = p_property and m.pinned_at is not null), '[]'),
    'latest', (select max(created_at) from property_messages where org_id = v_org and property_id = p_property),
    'unread', (select count(*) from property_messages where org_id = v_org and property_id = p_property
               and created_at > v_read and author_id is distinct from v_me),
    -- Threads with replies this person hasn't seen, so a reply to an old message isn't missed.
    'new_replies', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'body', left(r.body, 80), 'count', t.n) order by r.created_at)
                    from (select reply_to, count(*) as n from property_messages
                          where org_id = v_org and property_id = p_property and reply_to is not null
                            and created_at > v_read and author_id is distinct from v_me group by reply_to) t
                    join property_messages r on r.id = t.reply_to), '[]'));
end $$;

create function app.message_json(p_message uuid, p_me uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'type', 'message', 'id', m.id, 'body', m.body, 'created_at', m.created_at, 'edited', m.edited_at is not null,
    'pinned', m.pinned_at is not null, 'author', a.display_name, 'mine', m.author_id is not distinct from p_me,
    'editable', m.author_id is not distinct from p_me and m.created_at > now() - interval '15 minutes',
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('id', x.member_id, 'label', x.label, 'me', x.member_id is not distinct from p_me))
                          from message_mentions x where x.message_id = m.id), '[]'),
    'replies', coalesce((select jsonb_agg(app.message_json(r.id, p_me) order by r.created_at, r.id)
                         from property_messages r where r.org_id = m.org_id and r.property_id = m.property_id and r.reply_to = m.id), '[]'))
  from property_messages m left join memberships a on a.id = m.author_id where m.id = p_message;
$$;

-- Marks a chat read up to the newest message the person was shown, and quiets the bell for those messages.
create function public.mark_chat_read(p_property uuid, p_through timestamptz) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_me uuid; v_through timestamptz := least(p_through, clock_timestamp());
begin
  select org_id into v_org from properties where id = p_property;
  if v_org is null or v_through is null or v_org not in (select app.orgs_with('properties', 'read')) then return; end if;
  v_me := app.my_membership(v_org);
  insert into chat_reads(org_id, property_id, member_id, read_through) values (v_org, p_property, v_me, v_through)
    on conflict (member_id, property_id) do update set read_through = greatest(chat_reads.read_through, excluded.read_through);
  update notices n set read_at = clock_timestamp() from property_messages m
   where m.id = n.message_id and m.property_id = p_property and m.created_at <= v_through and n.member_id = v_me and n.read_at is null;
end $$;

-- Unread messages from other people, per property. Someone new starts from the day they joined.
create function public.chat_unread(p_org uuid) returns table (property_id uuid, unread bigint)
language sql stable set search_path = public as $$
  select m.property_id, count(*)
  from memberships me
  join property_messages m on m.org_id = me.org_id and m.author_id is distinct from me.id
  left join chat_reads r on r.member_id = me.id and r.property_id = m.property_id
  where me.id = app.my_membership(p_org) and m.created_at > coalesce(r.read_through, me.created_at)
  group by m.property_id;
$$;

create function public.my_notices(p_org uuid, p_limit int default 20)
returns table (id uuid, message_id uuid, property_id uuid, property_name text, author text, body text, created_at timestamptz, unread boolean)
language sql stable set search_path = public as $$
  select n.id, n.message_id, p.id, p.name, a.display_name, left(m.body, 140), n.created_at, n.read_at is null
  from notices n
  join property_messages m on m.id = n.message_id
  join properties p on p.id = m.property_id
  left join memberships a on a.id = m.author_id
  where n.org_id = p_org and n.member_id = app.my_membership(p_org)
  order by n.read_at is null desc, n.created_at desc limit least(p_limit, 100);
$$;

-- One notice, or all of them when p_notice is empty.
create function public.mark_notices_read(p_org uuid, p_notice uuid default null) returns void
language sql security definer set search_path = public as $$
  update notices set read_at = clock_timestamp()
   where org_id = p_org and member_id = app.my_membership(p_org) and read_at is null and (p_notice is null or id = p_notice);
$$;

------------------------------------------------------------------------------------------
-- 5. Automatic events. Written by the functions that do the work, not by triggers, so deleting
--    an appliance or a whole property doesn't post a false "undone".
------------------------------------------------------------------------------------------
create function app.post_event(p_org uuid, p_property uuid, p_kind text, p_body text) returns void
language sql security definer set search_path = public as $$
  insert into property_events(org_id, property_id, kind, body, actor_id)
  values (p_org, p_property, p_kind, p_body, app.my_membership(p_org));
$$;

create function app.part_label(p_part uuid) returns text
language sql stable security definer set search_path = public as $$
  select p.name || ' (' || a.name || ')' from asset_parts p join property_assets a on a.id = p.asset_id where p.id = p_part;
$$;

-- These four are unchanged from migration 2 except for the app.post_event line.
create or replace function public.log_part_replacement(p_part uuid, p_date date default null, p_spares_used int default 1, p_note text default null)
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
  perform app.post_event(v_part.org_id, v_part.property_id, 'part_replaced',
    app.part_label(p_part) || ' replaced'
    || case when p_date < v_today then ' on ' || to_char(p_date, 'FMMon FMDD, YYYY') else '' end
    || case when v_part.spares_on_hand is null then ''
            when v_part.spares_on_hand - v_taken = 1 then '. 1 spare left'
            else '. ' || (v_part.spares_on_hand - v_taken) || ' spares left' end);
  return v_id;
end $$;

create or replace function public.undo_part_replacement(p_replacement uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_rep part_replacements;
begin
  select * into v_rep from part_replacements where id = p_replacement for update;
  if v_rep.id is null or v_rep.org_id not in (select app.orgs_with('properties', 'delete')) then
    raise exception 'Not allowed to undo this replacement';
  end if;
  update asset_parts set spares_on_hand = spares_on_hand + v_rep.spares_taken where id = v_rep.part_id;
  delete from part_replacements where id = p_replacement;
  perform app.post_event(v_rep.org_id, (select property_id from asset_parts where id = v_rep.part_id), 'replacement_undone',
    app.part_label(v_rep.part_id) || ' replacement from ' || to_char(v_rep.replaced_on, 'FMMon FMDD, YYYY') || ' undone');
end $$;

create or replace function public.lock_record(p_table text, p_id uuid, p_reason text) returns uuid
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
  if p_table = 'properties' then perform app.post_event(v_org, p_id, 'property_locked', 'Property locked: ' || trim(p_reason)); end if;
  return v_lock;
end $$;

create or replace function public.unlock_record(p_table text, p_id uuid, p_reason text) returns void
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
  if p_table = 'properties' then perform app.post_event(v_lock.org_id, p_id, 'property_unlocked', 'Property unlocked: ' || trim(p_reason)); end if;
end $$;

------------------------------------------------------------------------------------------
-- 6. Grants
------------------------------------------------------------------------------------------
revoke all on function app.my_membership(uuid), app.my_memberships(), app.message_json(uuid, uuid), app.set_mentions(uuid, uuid[]),
  app.post_event(uuid, uuid, text, text), app.part_label(uuid) from public, anon, authenticated;
grant execute on function app.my_membership(uuid), app.my_memberships(), app.message_json(uuid, uuid) to authenticated;

do $$
declare f text;
begin
  foreach f in array array['chat_people(uuid)','post_message(uuid,text,uuid,uuid[])','edit_message(uuid,text,uuid[])',
      'delete_message(uuid)','delete_event(uuid)','pin_message(uuid,boolean)','property_chat(uuid,text,int,uuid)',
      'mark_chat_read(uuid,timestamptz)','chat_unread(uuid)','my_notices(uuid,int)','mark_notices_read(uuid,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
