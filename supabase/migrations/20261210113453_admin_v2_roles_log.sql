-- Admin v2, Stage 2: roles and the record (docs/admin-v2-plan.md C0, C1, C2, C3, C5, C9, L1).
--
-- What this migration guarantees:
-- 1. Owner and staff roles. The earliest staff row becomes the first owner (N-D13).
--    A trigger refuses any change that would leave no owner, from every path (C9).
-- 2. Names are kept forever in `people`, so the record always shows who did what,
--    also after a person leaves; `staff` stays the access grant (C0).
-- 3. The log only grows: no role, postgres included, can change, delete or truncate a
--    row without first dropping a trigger (C3). Each row carries a hash of its content
--    and of the row before it (L1), so a change made after dropping the trigger shows.
-- 4. The full log is for the owner only; each person reads their own rows in
--    "My activity" (C5). Reading either is logged.
-- 5. Changes to the team (staff added, removed, role) and, where Supabase allows it,
--    to Auth (authenticator added or removed, password changed) are logged by triggers.
--
-- Expand only: every function the live app calls keeps its name and arguments.
-- The applied migrations are not edited. The whole file runs in one transaction.

-- ── 1. People: every name, kept forever ───────────────────────────────────────────
create table if not exists public.people (
  user_id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  email_at_invite text check (char_length(email_at_invite) <= 254),
  first_added_at timestamptz not null default now()
);
create unique index if not exists people_email_key on public.people (lower(email_at_invite));
alter table public.people enable row level security;
revoke all on table public.people from anon, authenticated, service_role;

-- Today's staff, with the names their rows have now (N-D13).
insert into public.people (user_id, full_name, email_at_invite, first_added_at)
select s.user_id, s.full_name, u.email, s.created_at
from public.staff s
join auth.users u on u.id = s.user_id
on conflict (user_id) do nothing;

-- ── 2. Roles on staff ─────────────────────────────────────────────────────────────
do $$
begin
  create type public.staff_role as enum ('owner', 'staff');
exception
  when duplicate_object then null;
end
$$;
alter table public.staff add column if not exists role public.staff_role not null default 'staff';
alter table public.staff add column if not exists added_by uuid references auth.users (id);

-- A staff row added by hand (the runbook's SQL) gets its `people` row first.
create or replace function private.staff_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.people (user_id, full_name, email_at_invite)
  select new.user_id, new.full_name, u.email from auth.users u where u.id = new.user_id
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.staff_person() from public, anon, authenticated, service_role;
drop trigger if exists staff_person on public.staff;
create trigger staff_person
  before insert on public.staff
  for each row execute function private.staff_person();

alter table public.staff drop constraint if exists staff_person_fk;
alter table public.staff add constraint staff_person_fk foreign key (user_id) references public.people (user_id);

-- ── 3. The log only grows, and each row is chained to the one before (C3, L1) ──────
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (
  action in (
    -- Phase 5
    'view_list', 'view_lead', 'export', 'view_audit', 'status_changed', 'note_changed', 'deleted',
    -- Leads (Stage 3)
    'assigned', 'follow_up_set', 'closed', 'note_added', 'contact_logged', 'bulk_changed',
    -- Pages
    'view_dashboard', 'view_activity', 'view_team', 'view_visitors',
    -- Team and Auth
    'member_invited', 'member_added', 'role_changed', 'member_removed', 'member_restored',
    'mfa_reset', 'mfa_enrolled', 'mfa_removed', 'password_changed',
    -- Settings
    'mfa_policy_changed'
  )
);

-- The head of each chain: its last position and hash. One row per log, so every new log
-- row takes the next position under this row's lock (concurrent writers wait in turn,
-- and the chain cannot fork). Read and written only by the postgres-owned functions below.
create table if not exists private.log_chain (
  log text primary key check (log in ('audit_log', 'lead_notes')),
  seq bigint not null default 0,
  head bytea not null default decode(repeat('00', 32), 'hex')
);
alter table private.log_chain enable row level security;
revoke all on table private.log_chain from public, anon, authenticated, service_role;
insert into private.log_chain (log) values ('audit_log') on conflict (log) do nothing;

-- The hash of one log row: SHA-256 of the previous row's hash and this row's content,
-- in a fixed text form (UTC time to the microsecond; jsonb prints its keys in a fixed order).
create or replace function private.audit_row_hash(
  p_prev bytea, p_seq bigint, p_id bigint, p_at timestamptz, p_user uuid, p_action text, p_lead uuid, p_detail jsonb
)
returns bytea
language sql
stable
set search_path = ''
as $$
  select sha256(
    p_prev || convert_to(
      concat_ws('|',
        p_seq::text,
        p_id::text,
        to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        coalesce(p_user::text, '-'),
        p_action,
        coalesce(p_lead::text, '-'),
        p_detail::text
      ),
      'UTF8'
    )
  )
$$;
revoke all on function private.audit_row_hash(bytea, bigint, bigint, timestamptz, uuid, text, uuid, jsonb)
  from public, anon, authenticated, service_role;

alter table public.audit_log add column if not exists chain_seq bigint;
alter table public.audit_log add column if not exists prev_hash bytea;
alter table public.audit_log add column if not exists hash bytea;

-- The rows written before this migration join the chain in the order they were written.
do $$
declare
  r record;
  v_seq bigint;
  v_head bytea;
begin
  select c.seq, c.head into v_seq, v_head from private.log_chain c where c.log = 'audit_log' for update;
  for r in select * from public.audit_log a where a.hash is null order by a.id loop
    v_seq := v_seq + 1;
    update public.audit_log a
       set chain_seq = v_seq,
           prev_hash = v_head,
           hash = private.audit_row_hash(v_head, v_seq, r.id, r.at, r.user_id, r.action, r.lead_id, r.detail)
     where a.id = r.id
    returning a.hash into v_head;
  end loop;
  update private.log_chain set seq = v_seq, head = v_head where log = 'audit_log';
end
$$;
alter table public.audit_log alter column chain_seq set not null;
alter table public.audit_log alter column prev_hash set not null;
alter table public.audit_log alter column hash set not null;
create unique index if not exists audit_log_chain_seq_key on public.audit_log (chain_seq);
create index if not exists audit_log_user_idx on public.audit_log (user_id, at desc, id desc);

-- Every new row: the next position, the previous hash, its own hash. Whatever the
-- writer sends in these three columns is replaced.
create or replace function private.chain_audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq bigint;
  v_head bytea;
begin
  select c.seq, c.head into v_seq, v_head from private.log_chain c where c.log = 'audit_log' for update;
  new.chain_seq := v_seq + 1;
  new.prev_hash := v_head;
  -- The same bytes as private.audit_row_hash (the check uses that one; the tests prove
  -- they agree), written out here: calling a function that sets its own search_path
  -- costs more than the hash itself, once on every log write.
  new.hash := sha256(
    v_head || convert_to(
      concat_ws('|',
        new.chain_seq::text,
        new.id::text,
        to_char(new.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        coalesce(new.user_id::text, '-'),
        new.action,
        coalesce(new.lead_id::text, '-'),
        new.detail::text
      ),
      'UTF8'
    )
  );
  update private.log_chain set seq = new.chain_seq, head = new.hash where log = 'audit_log';
  return new;
end;
$$;
revoke all on function private.chain_audit_row() from public, anon, authenticated, service_role;
drop trigger if exists audit_log_chain on public.audit_log;
create trigger audit_log_chain
  before insert on public.audit_log
  for each row execute function private.chain_audit_row();

-- No change, no delete, no truncate, for every role (postgres included).
create or replace function private.refuse_log_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The % table only accepts new rows. A correction is a new row.', tg_table_name
    using errcode = '42501';
end;
$$;
revoke all on function private.refuse_log_change() from public, anon, authenticated, service_role;
drop trigger if exists audit_log_add_only on public.audit_log;
create trigger audit_log_add_only
  before update or delete on public.audit_log
  for each row execute function private.refuse_log_change();
drop trigger if exists audit_log_no_truncate on public.audit_log;
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function private.refuse_log_change();

-- The chain checked from its first row to its head (the owner's Audit log page).
-- Broken when a row's content no longer matches its hash, a row's previous hash is not
-- the hash of the row before it, a position is missing, or the head is not the last row.
create or replace function private.audit_chain_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ordered as (
    select a.chain_seq, a.prev_hash, a.hash,
           private.audit_row_hash(a.prev_hash, a.chain_seq, a.id, a.at, a.user_id, a.action, a.lead_id, a.detail) as computed,
           lag(a.hash) over (order by a.chain_seq) as before_hash,
           lag(a.chain_seq) over (order by a.chain_seq) as before_seq
    from public.audit_log a
  ),
  checked as (
    select count(*) as n,
           min(o.chain_seq) filter (
             where o.hash is distinct from o.computed
                or o.prev_hash is distinct from coalesce(o.before_hash, decode(repeat('00', 32), 'hex'))
                or o.chain_seq <> coalesce(o.before_seq, 0) + 1
           ) as first_broken,
           max(o.chain_seq) as last_seq,
           (array_agg(o.hash order by o.chain_seq desc))[1] as last_hash
    from ordered o
  )
  select jsonb_build_object(
    'rows', k.n,
    'first_broken', k.first_broken,
    'head_matches', c.seq = coalesce(k.last_seq, 0) and c.head = coalesce(k.last_hash, decode(repeat('00', 32), 'hex')),
    'intact', k.first_broken is null
              and c.seq = coalesce(k.last_seq, 0)
              and c.head = coalesce(k.last_hash, decode(repeat('00', 32), 'hex')),
    'seq', c.seq,
    'head', encode(c.head, 'hex')
  )
  from checked k
  cross join private.log_chain c
  where c.log = 'audit_log'
$$;
revoke all on function private.audit_chain_status() from public, anon, authenticated, service_role;

-- ── 4. The last owner (C9) ────────────────────────────────────────────────────────
-- Locks every owner row first, so two owners demoting each other at the same moment
-- cannot both succeed: the second waits for the first, then counts again.
create or replace function private.keep_an_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_others integer;
begin
  if old.role <> 'owner' or (tg_op = 'UPDATE' and new.role = 'owner') then
    return coalesce(new, old);
  end if;
  perform 1 from public.staff s where s.role = 'owner' for update;
  select count(*) into v_others from public.staff s where s.role = 'owner' and s.user_id <> old.user_id;
  if v_others = 0 then
    raise exception 'The firm must keep at least one owner. Make another person owner first.'
      using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function private.keep_an_owner() from public, anon, authenticated, service_role;
drop trigger if exists staff_keep_an_owner on public.staff;
create trigger staff_keep_an_owner
  before update of role or delete on public.staff
  for each row execute function private.keep_an_owner();

create or replace function private.refuse_staff_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Remove people one by one: the firm must keep at least one owner.' using errcode = '23514';
end;
$$;
revoke all on function private.refuse_staff_truncate() from public, anon, authenticated, service_role;
drop trigger if exists staff_no_truncate on public.staff;
create trigger staff_no_truncate
  before truncate on public.staff
  for each statement execute function private.refuse_staff_truncate();

-- A staff row belongs to one person for good: moving it to another account (and with
-- it the role) would bypass the log of team changes. Remove the row and add a new one.
create or replace function private.refuse_staff_user_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'A staff row cannot move to another person; remove it and add a new one'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.refuse_staff_user_change() from public, anon, authenticated, service_role;
drop trigger if exists staff_fixed_person on public.staff;
create trigger staff_fixed_person
  before update of user_id on public.staff
  for each row execute function private.refuse_staff_user_change();

-- Changes to the team are logged from every path (the admin from Stage 5, or the SQL
-- editor today: then the person is null, "outside the admin").
create or replace function private.log_staff_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'member_added', jsonb_build_object('person', new.user_id, 'role', new.role));
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'member_removed', jsonb_build_object('person', old.user_id, 'role', old.role));
  elsif new.role is distinct from old.role then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'role_changed', jsonb_build_object('person', new.user_id, 'from', old.role, 'to', new.role));
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function private.log_staff_change() from public, anon, authenticated, service_role;
drop trigger if exists staff_audit_change on public.staff;
create trigger staff_audit_change
  after insert or update or delete on public.staff
  for each row execute function private.log_staff_change();

-- The first owner: the earliest staff row (N-D13). Logged as a role change by the
-- trigger above, with no person (made by this migration, outside the admin).
update public.staff s
   set role = 'owner'
 where s.user_id = (select f.user_id from public.staff f order by f.created_at, f.user_id limit 1)
   and not exists (select 1 from public.staff o where o.role = 'owner');

-- ── 5. Who is the owner ──────────────────────────────────────────────────────────
create or replace function public.is_owner_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_staff_mfa()
     and coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (select 1 from public.staff s where s.user_id = (select auth.uid()) and s.role = 'owner');
$$;
revoke all on function public.is_owner_mfa() from public, anon, authenticated, service_role;
grant execute on function public.is_owner_mfa() to lead_admin;

-- The functions' owner reads names (RLS: only for a member with MFA). The team's own
-- owner role (firm_admin, C0) comes with the Team functions in Stage 5.
grant select on table public.people to lead_admin;
drop policy if exists "admin reads people" on public.people;
create policy "admin reads people" on public.people
  for select to lead_admin using ((select public.is_staff_mfa()));
grant execute on function private.audit_chain_status() to lead_admin;

-- ── 6. Functions ─────────────────────────────────────────────────────────────────
-- Who is asking: allowed (the sign-in rule), role and name, for the menu. Not logged:
-- it returns nothing about a lead or the log.
create or replace function public.admin_whoami()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_staff_mfa() then coalesce((
      select jsonb_build_object('allowed', true, 'role', s.role, 'name', coalesce(p.full_name, s.full_name))
      from public.staff s
      left join public.people p on p.user_id = s.user_id
      where s.user_id = private.staff_uid()
    ), jsonb_build_object('allowed', false))
    else jsonb_build_object('allowed', false)
  end
$$;

-- One lead: unchanged, except that the history shows names from `people` (kept forever).
create or replace function public.admin_get_lead(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lead jsonb;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select to_jsonb(l) into v_lead from public.leads l where l.id = p_id;
  if v_lead is null then
    return null;
  end if;
  insert into public.audit_log (user_id, action, lead_id) values (private.staff_uid(), 'view_lead', p_id);
  return jsonb_build_object(
    'lead', v_lead,
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('at', h.at, 'action', h.action, 'detail', h.detail, 'staff_name', h.full_name)
                       order by h.at desc, h.id desc)
      from (
        select a.at, a.action, a.detail, a.id, p.full_name
        from public.audit_log a
        left join public.people p on p.user_id = a.user_id
        where a.lead_id = p_id
        order by a.at desc, a.id desc
        limit 100
      ) h
    ), '[]'::jsonb)
  );
end;
$$;

-- The Phase 5 log page: now for the owner only (RO7). Kept for the live app until it
-- moves to admin_audit_log (dropped in Stage 8).
create or replace function public.admin_audit(p_page integer default 1)
returns table (at timestamptz, action text, detail jsonb, lead_id uuid, staff_name text, total bigint)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_total bigint;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select count(*) into v_total from public.audit_log;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_audit', jsonb_build_object('page', v_page));
  return query
    select a.at, a.action, a.detail, a.lead_id, p.full_name, v_total + 1
    from public.audit_log a
    left join public.people p on p.user_id = a.user_id
    order by a.at desc, a.id desc
    limit 50 offset (v_page - 1) * 50;
end;
$$;

-- The owner's Audit log (C5): 50 rows a page, newest first, with filters (person,
-- action, lead, received from–to in Central time). The chain's check (L1) reads the
-- whole log, so it runs only when the owner asks for it (p_check), never on every view
-- (correction 4). Reading it is logged first, with the filters, so the page shows its
-- own row.
create or replace function public.admin_audit_log(
  p_page integer default 1,
  p_person uuid default null,
  p_action text default null,
  p_lead uuid default null,
  p_from date default null,
  p_to date default null,
  p_check boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_from timestamptz := (p_from::timestamp at time zone 'America/Chicago');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'America/Chicago');
  v_total bigint;
  v_rows jsonb;
  v_chain jsonb;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_page > 100000 or (p_action is not null and char_length(p_action) > 40) then
    raise exception 'bad filter' using errcode = '22023';
  end if;
  -- The check reads the whole log, so it runs before this view's own row is written:
  -- writing a row takes the chain's lock until the end of the request, and other
  -- members' requests must not wait for a whole-log read. It is one statement, so it
  -- sees one consistent state of the rows and the head. Nothing is returned if the
  -- row below cannot be written.
  if p_check then
    v_chain := private.audit_chain_status();
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_audit', jsonb_strip_nulls(jsonb_build_object(
    'page', v_page, 'person', p_person, 'action', p_action, 'lead', p_lead, 'from', p_from, 'to', p_to,
    'check', case when p_check then true end)));
  select count(*) into v_total
  from public.audit_log a
  where (p_person is null or a.user_id = p_person)
    and (p_action is null or a.action = p_action)
    and (p_lead is null or a.lead_id = p_lead)
    and (v_from is null or a.at >= v_from)
    and (v_to is null or a.at < v_to);
  select coalesce(jsonb_agg(jsonb_build_object(
           'at', r.at, 'action', r.action, 'detail', r.detail, 'lead_id', r.lead_id,
           'user_id', r.user_id, 'staff_name', r.full_name)
         order by r.at desc, r.id desc), '[]'::jsonb)
    into v_rows
  from (
    select a.id, a.at, a.action, a.detail, a.lead_id, a.user_id, p.full_name
    from public.audit_log a
    left join public.people p on p.user_id = a.user_id
    where (p_person is null or a.user_id = p_person)
      and (p_action is null or a.action = p_action)
      and (p_lead is null or a.lead_id = p_lead)
      and (v_from is null or a.at >= v_from)
      and (v_to is null or a.at < v_to)
    order by a.at desc, a.id desc
    limit 50 offset (v_page - 1) * 50
  ) r;
  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.full_name) order by p.full_name)
                        from public.people p), '[]'::jsonb),
    'chain', v_chain
  );
end;
$$;

-- My activity (C5): the caller's own rows only, 50 a page, newest first. Logged first.
create or replace function public.admin_my_activity(p_page integer default 1)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_me uuid := private.staff_uid();
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_page > 100000 then
    raise exception 'bad page' using errcode = '22023';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (v_me, 'view_activity', jsonb_build_object('page', v_page));
  return jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('at', r.at, 'action', r.action, 'detail', r.detail, 'lead_id', r.lead_id)
                       order by r.at desc, r.id desc)
      from (
        select a.id, a.at, a.action, a.detail, a.lead_id
        from public.audit_log a
        where a.user_id = v_me
        order by a.at desc, a.id desc
        limit 50 offset (v_page - 1) * 50
      ) r
    ), '[]'::jsonb),
    'total', (select count(*) from public.audit_log a where a.user_id = v_me)
  );
end;
$$;

-- Owners and rights, as in Phase 5: CREATE on public only for these statements.
grant create on schema public to lead_admin;
alter function public.admin_get_lead(uuid) owner to lead_admin;
alter function public.admin_audit(integer) owner to lead_admin;
alter function public.admin_audit_log(integer, uuid, text, uuid, date, date, boolean) owner to lead_admin;
alter function public.admin_my_activity(integer) owner to lead_admin;
alter function public.admin_whoami() owner to lead_admin;
revoke create on schema public from lead_admin;

revoke all on function public.admin_audit_log(integer, uuid, text, uuid, date, date, boolean) from public, anon, service_role;
revoke all on function public.admin_my_activity(integer) from public, anon, service_role;
revoke all on function public.admin_whoami() from public, anon, service_role;
grant execute on function public.admin_audit_log(integer, uuid, text, uuid, date, date, boolean) to authenticated;
grant execute on function public.admin_my_activity(integer) to authenticated;
grant execute on function public.admin_whoami() to authenticated;

-- ── 7. Changes in Supabase Auth (C2) ─────────────────────────────────────────────
-- An authenticator verified or removed, and a password changed, are logged with the
-- person's own id, whoever made the change (the person, the owner, or the SQL editor).
-- Only the firm's people (current or former members) are logged. Any other account is
-- not part of the firm's record, and a row for it would block deleting that account.
-- `user_id` is the person the change is about. `by` is added only when a signed-in
-- person made the change for someone else (Supabase Auth's own connection and the SQL
-- editor carry no signed-in person, so a person's own change has no `by`).
create or replace function private.log_auth_row(p_user uuid, p_action text, p_detail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.people p where p.user_id = p_user) then
    return;
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (
    p_user,
    p_action,
    p_detail || case when auth.uid() is not null and auth.uid() <> p_user then jsonb_build_object('by', auth.uid()) else '{}'::jsonb end
  );
end;
$$;
revoke all on function private.log_auth_row(uuid, text, jsonb) from public, anon, authenticated, service_role;

create or replace function private.log_mfa_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status::text = 'verified' then
      perform private.log_auth_row(old.user_id, 'mfa_removed',
        jsonb_build_object('factor_id', old.id, 'type', old.factor_type::text));
    end if;
    return old;
  end if;
  if new.status::text = 'verified' and (tg_op = 'INSERT' or old.status::text is distinct from 'verified') then
    perform private.log_auth_row(new.user_id, 'mfa_enrolled',
      jsonb_build_object('factor_id', new.id, 'type', new.factor_type::text));
  end if;
  return new;
end;
$$;
revoke all on function private.log_mfa_change() from public, anon, authenticated, service_role;

create or replace function private.log_password_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    perform private.log_auth_row(new.id, 'password_changed', '{}'::jsonb);
  end if;
  return new;
end;
$$;
revoke all on function private.log_password_change() from public, anon, authenticated, service_role;

-- Supabase may refuse triggers on its own schema to the postgres role. Then nothing
-- here fails: the notice says so, the test "auth triggers" reports which case this
-- database is, and the app-side fallback of C2 applies (docs/admin-v2-plan.md).
do $$
begin
  drop trigger if exists audit_mfa_change on auth.mfa_factors;
  create trigger audit_mfa_change
    after insert or update of status or delete on auth.mfa_factors
    for each row execute function private.log_mfa_change();
  drop trigger if exists audit_password_change on auth.users;
  create trigger audit_password_change
    after update of encrypted_password on auth.users
    for each row execute function private.log_password_change();
exception
  when insufficient_privilege then
    raise notice 'Triggers on the auth schema were refused: the app-side fallback (C2) applies.';
end
$$;
