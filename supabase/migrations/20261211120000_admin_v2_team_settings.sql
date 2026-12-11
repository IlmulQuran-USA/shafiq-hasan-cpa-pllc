-- Admin v2, Stage 5: team and settings (docs/admin-v2-plan.md C0, C8, C9, C10, D, E1, F,
-- L2, L11; checklist A rows R4, RO5, RO6, 6.1 to 6.6, 7.1 to 7.5).
--
-- What this migration guarantees:
-- 1. The firm's sign-in rule (E1) is public.is_staff_mfa(), read on every call: a live
--    session of less than 8 hours, a staff row, and the second factor (aal2). Under the
--    policy "optional" only, a staff member (never an owner) with no verified
--    authenticator passes with the password alone (aal1). A switch back to "required", or
--    an authenticator set up, counts from the next request. For an owner at aal2 the
--    answer is exactly as before.
-- 2. Only an owner, with an authenticator code from the last 5 minutes (L2), manages the
--    team (invite, role, remove, restore, reset an authenticator, resend or withdraw an
--    invitation) and the policy. Each function writes its log row in its own transaction;
--    the changes to `staff` and `firm_settings` are logged by triggers, from every path.
-- 3. A removed person loses access in the same transaction as the log row: the staff row
--    and every session of theirs are deleted together. The ban in Supabase Auth (the app's
--    next step, docs/admin-v2-plan.md D) is the second lock; its result is logged too.
-- 4. One account per person: an invitation to an address that is or ever was a person of
--    the firm becomes a restore of the same account (or is refused for a current member).
-- 5. The last owner cannot be removed, demoted (the Stage 2 trigger, unchanged) or left
--    without an authenticator.
-- 6. The team's functions are owned by a new role, firm_admin, which cannot log in or
--    bypass RLS, and holds no right on leads or notes; lead_admin holds none on the team.
--    The few reads and deletes in the auth schema (sessions, authenticators, last
--    sign-in, ban state) are postgres-owned helpers in `private`, each checking the owner
--    itself. No right on the auth schema is granted to any role.
--
-- Expand only. The app that is live while this is pushed keeps working until its pull
-- request is merged: every function it calls keeps its name, arguments and answers
-- (admin_whoami included; the new app asks admin_me). The applied migrations are not
-- edited. The whole file is one transaction: if any step fails, nothing is changed.

-- ── 0. The rights this migration relies on, checked first ─────────────────────────
-- The helpers in section 4 run with the rights of the role that creates them (postgres,
-- with `supabase db push`). On the hosted project postgres is not a superuser, so its
-- rights in the auth schema are checked here, before anything is created. If one is
-- missing, the push stops with this message and nothing at all is changed.
-- check:begin
do $$
declare
  v_missing text[] := array[]::text[];
begin
  if not has_table_privilege('auth.sessions', 'SELECT') then v_missing := array_append(v_missing, 'select on auth.sessions'); end if;
  if not has_table_privilege('auth.sessions', 'DELETE') then v_missing := array_append(v_missing, 'delete on auth.sessions'); end if;
  if not has_table_privilege('auth.mfa_factors', 'SELECT') then v_missing := array_append(v_missing, 'select on auth.mfa_factors'); end if;
  if not has_table_privilege('auth.mfa_factors', 'DELETE') then v_missing := array_append(v_missing, 'delete on auth.mfa_factors'); end if;
  if not has_column_privilege('auth.users', 'email', 'SELECT')
     or not has_column_privilege('auth.users', 'last_sign_in_at', 'SELECT')
     or not has_column_privilege('auth.users', 'banned_until', 'SELECT')
     or not has_column_privilege('auth.users', 'email_confirmed_at', 'SELECT') then
    v_missing := array_append(v_missing, 'select on auth.users (email, last_sign_in_at, banned_until, email_confirmed_at)');
  end if;
  if cardinality(v_missing) > 0 then
    raise exception 'Stage 5 (team and settings) stopped before changing anything: the role % lacks %.',
      current_user, array_to_string(v_missing, ', ')
      using errcode = '42501',
            hint = 'Nothing was applied. See "If the migration fails halfway" in the Stage 5 pull request.';
  end if;
end
$$;
-- check:end

-- ── 1. New actions in the log ─────────────────────────────────────────────────────
-- The whole list again (a check constraint is replaced, never edited), plus the result
-- of the ban and of lifting it in Supabase Auth (D: "a failed ban is shown and logged").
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
    'mfa_policy_changed',
    -- Stage 4
    'audit_downloaded',
    -- Stage 5: Supabase Auth's answer to the ban and to lifting it
    'sign_in_blocked', 'sign_in_unblocked'
  )
);

-- ── 2. The firm's settings (C10) ──────────────────────────────────────────────────
-- One row, always there. The policy is read on every call of is_staff_mfa().
create table if not exists public.firm_settings (
  id boolean primary key default true check (id),
  mfa_policy text not null default 'required' check (mfa_policy in ('required', 'optional')),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.people (user_id)
);
alter table public.firm_settings enable row level security;
revoke all on table public.firm_settings from anon, authenticated, service_role;
insert into public.firm_settings (id) select true where not exists (select 1 from public.firm_settings);

-- A change of policy is logged from every path (the admin, or the SQL editor: then the
-- person is null). The row cannot be removed: without it the rule would fall back to
-- "required" silently, and the record would not say so.
create or replace function private.log_settings_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'INSERT') then
    raise exception 'The firm''s settings are one row; change it, never remove or add one' using errcode = '42501';
  end if;
  if new.mfa_policy is distinct from old.mfa_policy then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'mfa_policy_changed', jsonb_build_object('from', old.mfa_policy, 'to', new.mfa_policy));
  end if;
  return new;
end;
$$;
revoke all on function private.log_settings_change() from public, anon, authenticated, service_role;
drop trigger if exists firm_settings_change on public.firm_settings;
create trigger firm_settings_change
  after update on public.firm_settings
  for each row execute function private.log_settings_change();
drop trigger if exists firm_settings_one_row on public.firm_settings;
create trigger firm_settings_one_row
  before insert or delete on public.firm_settings
  for each row execute function private.log_settings_change();

create or replace function private.refuse_settings_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The firm''s settings are one row; change it, never remove it' using errcode = '42501';
end;
$$;
revoke all on function private.refuse_settings_truncate() from public, anon, authenticated, service_role;
drop trigger if exists firm_settings_no_truncate on public.firm_settings;
create trigger firm_settings_no_truncate
  before truncate on public.firm_settings
  for each statement execute function private.refuse_settings_truncate();

-- The policy as the rule reads it: "required" unless the row says "optional".
create or replace function private.mfa_policy()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select f.mfa_policy from public.firm_settings f where f.id), 'required')
$$;
revoke all on function private.mfa_policy() from public, anon, authenticated, service_role;

-- ── 3. The firm's sign-in rule (E1) ───────────────────────────────────────────────
-- The name stays: every policy and function uses it. For aal2 the answer is the same as
-- before (session, staff row). The aal1 branch is new and narrow: a staff member, the
-- policy "optional", and no verified authenticator (an unfinished set-up counts as none).
create or replace function public.is_staff_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from auth.sessions a
           where a.id::text = (select auth.jwt() ->> 'session_id')
             and a.user_id = (select auth.uid())
             and (a.not_after is null or a.not_after > now())
             -- D5: a sign-in lasts 8 hours at most (the app checks the same limit).
             and a.created_at > now() - interval '8 hours'
         )
     and exists (
           select 1 from public.staff s
           where s.user_id = (select auth.uid())
             and (
               coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
               or (
                 coalesce((select auth.jwt() ->> 'aal'), '') = 'aal1'
                 and s.role = 'staff'
                 and private.mfa_policy() = 'optional'
                 and not exists (
                       select 1 from auth.mfa_factors m
                       where m.user_id = s.user_id and m.status::text = 'verified'
                     )
               )
             )
         );
$$;

-- ── 4. Postgres-owned helpers for the auth schema (C0) ────────────────────────────
-- Each checks the caller itself; none is open to the API roles (private schema, and
-- execute revoked). Only firm_admin and lead_admin get the ones they need.

-- The caller has a verified authenticator.
create or replace function private.my_factor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.mfa_factors m
    where m.user_id = (select auth.uid()) and m.status::text = 'verified'
  )
$$;
revoke all on function private.my_factor() from public, anon, authenticated, service_role;

-- What the Team page shows about each person's account: email, last sign-in, whether
-- the invitation was accepted, whether sign-in is blocked, whether they have an
-- authenticator. For the firm's people only, and for an owner only.
create or replace function private.team_facts()
returns table (user_id uuid, email text, last_sign_in_at timestamptz, accepted boolean, banned boolean, has_factor boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.last_sign_in_at,
           (u.email_confirmed_at is not null or u.last_sign_in_at is not null),
           coalesce(u.banned_until > now(), false),
           exists (select 1 from auth.mfa_factors m where m.user_id = u.id and m.status::text = 'verified')
    from auth.users u
    where exists (select 1 from public.people p where p.user_id = u.id);
end;
$$;
revoke all on function private.team_facts() from public, anon, authenticated, service_role;

-- The account of an email address, if Supabase Auth has one (one account per email).
create or replace function private.account_of_email(p_email text)
returns table (user_id uuid, accepted boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select u.id, (u.email_confirmed_at is not null or u.last_sign_in_at is not null)
    from auth.users u
    where lower(u.email::text) = lower(btrim(p_email))
    limit 1;
end;
$$;
revoke all on function private.account_of_email(text) from public, anon, authenticated, service_role;

-- One person's account email and whether they ever accepted (an owner only).
create or replace function private.account_facts(p_user uuid)
returns table (email text, accepted boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select u.email::text, (u.email_confirmed_at is not null or u.last_sign_in_at is not null)
    from auth.users u where u.id = p_user;
end;
$$;
revoke all on function private.account_facts(uuid) from public, anon, authenticated, service_role;

-- Whether a person has a verified authenticator (an owner only).
create or replace function private.has_factor(p_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return exists (select 1 from auth.mfa_factors m where m.user_id = p_user and m.status::text = 'verified');
end;
$$;
revoke all on function private.has_factor(uuid) from public, anon, authenticated, service_role;

-- Ends every session of a person: an open browser is refused on its next request
-- (is_staff_mfa() needs the session). An owner only; returns how many ended.
create or replace function private.end_sessions(p_user uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from auth.sessions s where s.user_id = p_user;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function private.end_sessions(uuid) from public, anon, authenticated, service_role;

-- Removes every authenticator of a person, as the lost-phone runbook did by hand. The
-- Auth trigger of Stage 2 logs each verified one as mfa_removed, with the owner as `by`.
create or replace function private.reset_factors(p_user uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  delete from auth.mfa_factors m where m.user_id = p_user;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function private.reset_factors(uuid) from public, anon, authenticated, service_role;

-- ── 5. Team changes, logged by the Stage 2 trigger, now with restore and reason ────
-- A restore (the same account back, R4) is logged as member_restored instead of
-- member_added; a removal carries its reason, and a withdrawn invitation says so. Both
-- are set by the team functions for their own transaction only; a change made in the
-- SQL editor is logged as before.
create or replace function private.log_staff_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (user_id, action, detail)
    values (
      auth.uid(),
      case when current_setting('app.team_restore', true) = 'on' then 'member_restored' else 'member_added' end,
      jsonb_build_object('person', new.user_id, 'role', new.role));
  elsif tg_op = 'DELETE' then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'member_removed', jsonb_strip_nulls(jsonb_build_object(
      'person', old.user_id,
      'role', old.role,
      'reason', nullif(current_setting('app.team_reason', true), ''),
      'withdrawn', case when current_setting('app.team_withdrawn', true) = 'on' then true end)));
  elsif new.role is distinct from old.role then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'role_changed', jsonb_build_object('person', new.user_id, 'from', old.role, 'to', new.role));
  end if;
  return coalesce(new, old);
end;
$$;

-- ── 6. The owner of the team's functions (C0) ─────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'firm_admin') then
    create role firm_admin nologin noinherit;
  end if;
end
$$;
-- postgres must be able to SET ROLE firm_admin to make it a function owner (PG 16+).
grant firm_admin to postgres;

grant usage on schema public to firm_admin;
grant usage on schema private to firm_admin;
grant execute on function public.is_staff_mfa() to firm_admin;
grant execute on function public.is_owner_mfa() to firm_admin;
grant execute on function private.staff_uid() to firm_admin;
grant execute on function private.fresh_code() to firm_admin;
grant execute on function private.require_owner_fresh_code() to firm_admin;
grant execute on function private.reason(text) to firm_admin;
grant execute on function private.mfa_policy() to firm_admin, lead_admin;
grant execute on function private.my_factor() to firm_admin, lead_admin;
grant execute on function private.team_facts() to firm_admin;
grant execute on function private.account_of_email(text) to firm_admin;
grant execute on function private.account_facts(uuid) to firm_admin;
grant execute on function private.has_factor(uuid) to firm_admin;
grant execute on function private.end_sessions(uuid) to firm_admin;
grant execute on function private.reset_factors(uuid) to firm_admin;

grant select on table public.people to firm_admin;
grant select, insert, delete on table public.staff to firm_admin;
grant update (role) on table public.staff to firm_admin;
grant select on table public.firm_settings to firm_admin;
grant update (mfa_policy, updated_at, updated_by) on table public.firm_settings to firm_admin;
grant insert on table public.audit_log to firm_admin;

-- RLS still applies inside the functions: an owner with the second factor, or nothing.
drop policy if exists "team reads people" on public.people;
create policy "team reads people" on public.people
  for select to firm_admin using ((select public.is_owner_mfa()));
drop policy if exists "team reads staff" on public.staff;
create policy "team reads staff" on public.staff
  for select to firm_admin using ((select public.is_owner_mfa()));
drop policy if exists "team adds staff" on public.staff;
create policy "team adds staff" on public.staff
  for insert to firm_admin with check ((select public.is_owner_mfa()));
drop policy if exists "team changes roles" on public.staff;
create policy "team changes roles" on public.staff
  for update to firm_admin using ((select public.is_owner_mfa())) with check ((select public.is_owner_mfa()));
drop policy if exists "team removes staff" on public.staff;
create policy "team removes staff" on public.staff
  for delete to firm_admin using ((select public.is_owner_mfa()));
drop policy if exists "team reads settings" on public.firm_settings;
create policy "team reads settings" on public.firm_settings
  for select to firm_admin using ((select public.is_owner_mfa()));
drop policy if exists "team changes settings" on public.firm_settings;
create policy "team changes settings" on public.firm_settings
  for update to firm_admin using ((select public.is_owner_mfa())) with check ((select public.is_owner_mfa()));
drop policy if exists "team writes own audit rows" on public.audit_log;
create policy "team writes own audit rows" on public.audit_log
  for insert to firm_admin
  with check ((select public.is_owner_mfa()) and user_id = (select private.staff_uid()));

-- ── 7. Who is asking, for the new app (E2) ────────────────────────────────────────
-- allowed: the sign-in rule (E1). For a member who is allowed: role, name, whether they
-- have an authenticator, and the policy (the Settings page and the "set up an
-- authenticator" note). For anyone else only has_factor, which tells the sign-in page
-- whether to ask for the code or to set one up. Not logged: it returns nothing about a
-- lead, the log or another person. admin_whoami (the live app's) stays as it is.
create or replace function public.admin_me()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_staff_mfa() then coalesce((
      select jsonb_build_object(
               'allowed', true,
               'role', s.role,
               'name', coalesce(p.full_name, s.full_name),
               'has_factor', private.my_factor(),
               'policy', private.mfa_policy())
      from public.staff s
      left join public.people p on p.user_id = s.user_id
      where s.user_id = private.staff_uid()
    ), jsonb_build_object('allowed', false, 'has_factor', private.my_factor()))
    else jsonb_build_object('allowed', false, 'has_factor', private.my_factor())
  end
$$;

-- ── 8. The team (C8) ──────────────────────────────────────────────────────────────
-- A name as the team keeps it: trimmed, 1 to 100 characters, or 22023.
create or replace function private.person_name(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_name, ''));
begin
  if char_length(v) < 1 or char_length(v) > 100 then
    raise exception 'a name of 1 to 100 characters' using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke all on function private.person_name(text) from public, anon, authenticated, service_role;
grant execute on function private.person_name(text) to firm_admin;

-- Every person of the firm, current and former: name, email, role, added, last sign-in,
-- authenticator, removed, invitation accepted, sign-in blocked. Logged as view_team, in
-- the same transaction. An owner only.
create or replace function public.team_list()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (user_id, action, detail) values (private.staff_uid(), 'view_team', '{}'::jsonb);
  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', p.user_id,
           'name', p.full_name,
           'email', coalesce(f.email, p.email_at_invite),
           'role', s.role,
           'added_at', coalesce(s.created_at, p.first_added_at),
           'last_sign_in_at', f.last_sign_in_at,
           'has_factor', coalesce(f.has_factor, false),
           'removed', s.user_id is null,
           'accepted', coalesce(f.accepted, false),
           'banned', coalesce(f.banned, false))
         order by (s.user_id is null), s.role, lower(p.full_name), p.user_id), '[]'::jsonb)
    into v_rows
  from public.people p
  left join public.staff s on s.user_id = p.user_id
  left join private.team_facts() f on f.user_id = p.user_id;
  return jsonb_build_object('rows', v_rows, 'policy', private.mfa_policy(), 'me', private.staff_uid());
end;
$$;

-- Step one of an invitation, before Supabase Auth sends the email (D): the owner, the
-- fresh code, the fields; then one account per person (R4):
-- - a current member: refused (AD010);
-- - a former member (the address, or the account of the address, is a person): the
--   answer is "restore", and the app restores that same account (team_restore);
-- - otherwise member_invited is written here, before the email is sent, and the answer
--   says whether Auth already has an account for the address (then no new one is made).
create or replace function public.team_begin_invite(p_email text, p_name text, p_role public.staff_role)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text;
  v_person uuid;
  v_account uuid;
  v_accepted boolean;
begin
  perform private.require_owner_fresh_code();
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'an email address' using errcode = '22023';
  end if;
  v_name := private.person_name(p_name);
  if p_role is null then
    raise exception 'a role' using errcode = '22023';
  end if;
  select a.user_id, a.accepted into v_account, v_accepted from private.account_of_email(v_email) a;
  select p.user_id into v_person
  from public.people p
  where lower(p.email_at_invite) = v_email or p.user_id = v_account
  limit 1;
  if v_person is not null then
    if exists (select 1 from public.staff s where s.user_id = v_person) then
      raise exception 'already a member of the team' using errcode = 'AD010';
    end if;
    return jsonb_build_object('mode', 'restore', 'user_id', v_person);
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'member_invited', jsonb_build_object('email', v_email, 'role', p_role));
  return jsonb_build_object('mode', 'invite', 'user_id', v_account, 'accepted', coalesce(v_accepted, false));
end;
$$;

-- Step three of an invitation, after Supabase Auth made (or already had) the account:
-- the person and their staff row. The account must have the invited address and never
-- have been a person (a former one is restored instead). Logged as member_added by the
-- staff trigger.
create or replace function public.team_add_member(p_user uuid, p_email text, p_name text, p_role public.staff_role)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_email text;
begin
  perform private.require_owner_fresh_code();
  v_name := private.person_name(p_name);
  if p_role is null or p_user is null then
    raise exception 'a person and a role' using errcode = '22023';
  end if;
  select f.email into v_email from private.account_facts(p_user) f;
  if v_email is null then
    raise exception 'no such account' using errcode = 'P0002';
  end if;
  if lower(v_email) <> lower(btrim(coalesce(p_email, ''))) then
    raise exception 'the account has another address' using errcode = '22023';
  end if;
  if exists (select 1 from public.people p where p.user_id = p_user) then
    raise exception 'already a person of the firm: restore them instead' using errcode = 'AD010';
  end if;
  insert into public.staff (user_id, full_name, role, added_by) values (p_user, v_name, p_role, private.staff_uid());
end;
$$;

-- A role. The last owner stays (the Stage 2 trigger: 23514; two owners demoting each
-- other at the same moment: one of them waits, or gets 40P01 and may try again).
create or replace function public.team_set_role(p_user uuid, p_role public.staff_role)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_owner_fresh_code();
  if p_role is null then
    raise exception 'a role' using errcode = '22023';
  end if;
  if not exists (select 1 from public.staff s where s.user_id = p_user) then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
  update public.staff s set role = p_role where s.user_id = p_user and s.role is distinct from p_role;
end;
$$;

-- Remove a member (6.3): the staff row and every session end together, with the log row
-- (member_removed with the reason, from the trigger). The account and the person stay
-- (R4). Then the app bans the account (D) and logs the answer (team_log_sign_in). Asked
-- again for someone already removed, it only ends their sessions again (the ban's retry).
-- An owner cannot remove themselves here (another owner can).
create or replace function public.team_remove(p_user uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_removed boolean := false;
begin
  perform private.require_owner_fresh_code();
  v_reason := private.reason(p_reason);
  if p_user = private.staff_uid() then
    raise exception 'you cannot remove yourself' using errcode = 'AD011';
  end if;
  if not exists (select 1 from public.people p where p.user_id = p_user) then
    raise exception 'not a person of the firm' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.staff s where s.user_id = p_user) then
    perform set_config('app.team_reason', v_reason, true);
    delete from public.staff s where s.user_id = p_user;
    perform set_config('app.team_reason', '', true);
    v_removed := true;
  end if;
  return jsonb_build_object('removed', v_removed, 'sessions', private.end_sessions(p_user));
end;
$$;

-- Withdraw an invitation nobody accepted: as a removal (the staff row and any session end
-- with the log row, marked withdrawn), then the app blocks the unused account's sign-in.
-- Sending the invitation again later is a restore of the same account (R4).
create or replace function public.team_withdraw_invite(p_user uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_accepted boolean;
begin
  perform private.require_owner_fresh_code();
  select f.accepted into v_accepted from private.account_facts(p_user) f;
  if v_accepted is null or not exists (select 1 from public.staff s where s.user_id = p_user) then
    raise exception 'no open invitation' using errcode = 'P0002';
  end if;
  if v_accepted then
    raise exception 'the invitation was accepted: remove the member instead' using errcode = 'AD012';
  end if;
  perform set_config('app.team_withdrawn', 'on', true);
  delete from public.staff s where s.user_id = p_user;
  perform set_config('app.team_withdrawn', '', true);
  return jsonb_build_object('removed', true, 'sessions', private.end_sessions(p_user));
end;
$$;

-- Send an invitation nobody accepted once more: logged as member_invited (resend) before
-- the email goes, with the address the app gives Supabase Auth.
create or replace function public.team_resend_invite(p_user uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_accepted boolean;
  v_role public.staff_role;
begin
  perform private.require_owner_fresh_code();
  select f.email, f.accepted into v_email, v_accepted from private.account_facts(p_user) f;
  select s.role into v_role from public.staff s where s.user_id = p_user;
  if v_email is null or v_role is null then
    raise exception 'no open invitation' using errcode = 'P0002';
  end if;
  if v_accepted then
    raise exception 'the invitation was accepted already' using errcode = 'AD012';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'member_invited',
          jsonb_build_object('person', p_user, 'email', lower(v_email), 'role', v_role, 'resend', true));
  return v_email;
end;
$$;

-- Restore a former member (R4: the same account, never a new one), with a role. Logged
-- as member_restored by the staff trigger. Then the app lifts the ban, and, if they never
-- accepted the first invitation, sends it again. Asked for someone who is a member
-- already, it changes nothing (the retry of lifting the ban).
create or replace function public.team_restore(p_user uuid, p_role public.staff_role)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_email text;
  v_accepted boolean;
  v_restored boolean := false;
begin
  perform private.require_owner_fresh_code();
  if p_role is null then
    raise exception 'a role' using errcode = '22023';
  end if;
  select p.full_name into v_name from public.people p where p.user_id = p_user;
  if v_name is null then
    raise exception 'not a person of the firm' using errcode = 'P0002';
  end if;
  select f.email, f.accepted into v_email, v_accepted from private.account_facts(p_user) f;
  if not exists (select 1 from public.staff s where s.user_id = p_user) then
    perform set_config('app.team_restore', 'on', true);
    insert into public.staff (user_id, full_name, role, added_by) values (p_user, v_name, p_role, private.staff_uid());
    perform set_config('app.team_restore', '', true);
    v_restored := true;
  end if;
  return jsonb_build_object('restored', v_restored, 'email', v_email, 'accepted', coalesce(v_accepted, false));
end;
$$;

-- Supabase Auth's answer to the ban (blocked = true) or to lifting it (false), logged by
-- the owner who asked, with a short code when it failed. The closing step of D.
create or replace function public.team_log_sign_in(p_user uuid, p_blocked boolean, p_ok boolean, p_code text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_blocked is null or p_ok is null or (p_code is not null and p_code !~ '^[A-Za-z0-9_:.-]{1,30}$') then
    raise exception 'bad answer' using errcode = '22023';
  end if;
  if not exists (select 1 from public.people p where p.user_id = p_user) then
    raise exception 'not a person of the firm' using errcode = 'P0002';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(),
          case when p_blocked then 'sign_in_blocked' else 'sign_in_unblocked' end,
          jsonb_strip_nulls(jsonb_build_object('person', p_user, 'ok', p_ok, 'code', case when not p_ok then p_code end)));
end;
$$;

-- Reset a member's authenticator (6.4), as the lost-phone runbook does: every factor and
-- every session go, so they sign in with the password and set up a new one. Never the
-- last owner's: an owner keeps at least one other owner with an authenticator, checked
-- under the lock of the owner rows (two owners resetting each other: the second is
-- refused, 23514).
create or replace function public.team_reset_mfa(p_user uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role public.staff_role;
  v_others integer;
  v_n integer;
begin
  perform private.require_owner_fresh_code();
  select s.role into v_role from public.staff s where s.user_id = p_user;
  if v_role is null then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
  if v_role = 'owner' then
    perform 1 from public.staff s where s.role = 'owner' order by s.user_id for update;
    select count(*) into v_others
    from public.staff s
    where s.role = 'owner' and s.user_id <> p_user and private.has_factor(s.user_id);
    if v_others = 0 then
      raise exception 'The firm must keep an owner with an authenticator.' using errcode = '23514';
    end if;
  end if;
  v_n := private.reset_factors(p_user);
  perform private.end_sessions(p_user);
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'mfa_reset', jsonb_build_object('person', p_user, 'factors', v_n));
  return v_n;
end;
$$;

-- ── 9. The firm's policy (C10, 7.3, 7.5) ──────────────────────────────────────────
-- An owner with a fresh code, and the warning ticked (acknowledged), or nothing changes.
-- Logged by the settings trigger (mfa_policy_changed, from and to).
create or replace function public.settings_set_mfa_policy(p_policy text, p_acknowledged boolean)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_owner_fresh_code();
  if p_policy is null or p_policy not in ('required', 'optional') then
    raise exception 'required or optional' using errcode = '22023';
  end if;
  if not coalesce(p_acknowledged, false) then
    raise exception 'the warning must be read and ticked' using errcode = 'AD013';
  end if;
  update public.firm_settings f
     set mfa_policy = p_policy, updated_at = now(), updated_by = private.staff_uid()
   where f.id and f.mfa_policy is distinct from p_policy;
  return p_policy;
end;
$$;

-- ── 10. Owners and rights ─────────────────────────────────────────────────────────
grant create on schema public to lead_admin;
alter function public.admin_me() owner to lead_admin;
revoke create on schema public from lead_admin;

grant create on schema public to firm_admin;
alter function public.team_list() owner to firm_admin;
alter function public.team_begin_invite(text, text, public.staff_role) owner to firm_admin;
alter function public.team_add_member(uuid, text, text, public.staff_role) owner to firm_admin;
alter function public.team_set_role(uuid, public.staff_role) owner to firm_admin;
alter function public.team_remove(uuid, text) owner to firm_admin;
alter function public.team_withdraw_invite(uuid) owner to firm_admin;
alter function public.team_resend_invite(uuid) owner to firm_admin;
alter function public.team_restore(uuid, public.staff_role) owner to firm_admin;
alter function public.team_log_sign_in(uuid, boolean, boolean, text) owner to firm_admin;
alter function public.team_reset_mfa(uuid) owner to firm_admin;
alter function public.settings_set_mfa_policy(text, boolean) owner to firm_admin;
revoke create on schema public from firm_admin;

revoke all on function public.admin_me() from public, anon, service_role;
revoke all on function public.team_list() from public, anon, service_role;
revoke all on function public.team_begin_invite(text, text, public.staff_role) from public, anon, service_role;
revoke all on function public.team_add_member(uuid, text, text, public.staff_role) from public, anon, service_role;
revoke all on function public.team_set_role(uuid, public.staff_role) from public, anon, service_role;
revoke all on function public.team_remove(uuid, text) from public, anon, service_role;
revoke all on function public.team_withdraw_invite(uuid) from public, anon, service_role;
revoke all on function public.team_resend_invite(uuid) from public, anon, service_role;
revoke all on function public.team_restore(uuid, public.staff_role) from public, anon, service_role;
revoke all on function public.team_log_sign_in(uuid, boolean, boolean, text) from public, anon, service_role;
revoke all on function public.team_reset_mfa(uuid) from public, anon, service_role;
revoke all on function public.settings_set_mfa_policy(text, boolean) from public, anon, service_role;

grant execute on function public.admin_me() to authenticated;
grant execute on function public.team_list() to authenticated;
grant execute on function public.team_begin_invite(text, text, public.staff_role) to authenticated;
grant execute on function public.team_add_member(uuid, text, text, public.staff_role) to authenticated;
grant execute on function public.team_set_role(uuid, public.staff_role) to authenticated;
grant execute on function public.team_remove(uuid, text) to authenticated;
grant execute on function public.team_withdraw_invite(uuid) to authenticated;
grant execute on function public.team_resend_invite(uuid) to authenticated;
grant execute on function public.team_restore(uuid, public.staff_role) to authenticated;
grant execute on function public.team_log_sign_in(uuid, boolean, boolean, text) to authenticated;
grant execute on function public.team_reset_mfa(uuid) to authenticated;
grant execute on function public.settings_set_mfa_policy(text, boolean) to authenticated;
