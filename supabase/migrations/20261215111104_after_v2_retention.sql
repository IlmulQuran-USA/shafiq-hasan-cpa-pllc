-- After v2, item 4: leads deleted after the firm's retention period (docs/admin-v2-plan.md P4;
-- the firm keeps a form request for 1 year, D54).
--
-- Expand only: two new columns (empty), one new table, new functions, the settings
-- trigger with one more branch, and the log's action list with one more action. The app
-- that is live while this is pushed never calls anything here, and nothing it calls
-- changes. The whole file is one transaction.
--
-- What this migration guarantees:
-- 1. Off by default. After this migration the rule is off (retention_months is null),
--    and while it is off nothing is ever deleted automatically.
-- 2. Only an owner turns it on, changes it or turns it off: off, 12, 24 or 36 months,
--    with an authenticator code from the last 5 minutes (as for the sign-in rule). Every
--    change is logged by the settings trigger with the old and the new value.
-- 3. When it is on, the daily job deletes the leads received (Central date) before the
--    run's day minus that many months, whatever their status, oldest first, at most 200
--    a day. Never on the day the rule was turned on or changed: the first deletion is in
--    the first run on a later Central date. A second run on the same day deletes nothing.
-- 4. A lead goes exactly as with an owner's delete: its notes go by the cascade and keep
--    their places in the notes' chain (lead_note_gone); the existing lead trigger writes
--    the same "deleted" row, with no person, the reason "retention", the form, the
--    received time and the number of notes. No name, email, phone, company or message.
--    Both chains stay intact.
-- 5. Only the daily job's own path runs it: the public function checks the job's token
--    exactly as run_daily_job does (private.job_token_ok, unchanged). The job's role gets
--    the right to run one function and no right on any table.
-- 6. Owners see how many leads the next run would delete and the oldest lead's received
--    date; counts and one date only.

-- ── 1. One more action in the log ─────────────────────────────────────────────────
-- The whole list again (a check constraint is replaced, never edited), plus the change
-- of the retention rule.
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
    'sign_in_blocked', 'sign_in_unblocked',
    -- After v2 (P2): note templates
    'template_added', 'template_changed', 'template_removed',
    -- After v2 (P4): the retention rule
    'retention_changed'
  )
);

-- ── 2. The setting ────────────────────────────────────────────────────────────────
-- Null: off. The date is the Central date of the last change (null until the first).
alter table public.firm_settings
  add column if not exists retention_months smallint check (retention_months in (12, 24, 36)),
  add column if not exists retention_changed_on date;

-- The settings trigger: as in Stage 5, plus the retention rule's change, from every path
-- (the admin, or the SQL editor: then the person is null). Months, or null for off.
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
  if new.retention_months is distinct from old.retention_months then
    insert into public.audit_log (user_id, action, detail)
    values (auth.uid(), 'retention_changed', jsonb_build_object('from', old.retention_months, 'to', new.retention_months));
  end if;
  return new;
end;
$$;
revoke all on function private.log_settings_change() from public, anon, authenticated, service_role;

-- ── 3. The days the rule ran ──────────────────────────────────────────────────────
-- One row per Central day on which the rule ran (and how many leads went). No content.
create table if not exists private.retention_run (
  day date primary key,
  deleted integer not null default 0 check (deleted between 0 and 200),
  run_at timestamptz not null default now()
);
alter table private.retention_run enable row level security;
revoke all on table private.retention_run from public, anon, authenticated, service_role;

-- ── 4. The rule's arithmetic (postgres-owned: no API role has a right on leads) ────
-- The instant before which a lead is deleted on a run of Central date p_day: 00:00
-- Central on (p_day - p_months months). A lead received on that date is kept.
create or replace function private.retention_cutoff(p_day date, p_months integer)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select ((p_day - make_interval(months => p_months))::date)::timestamp at time zone 'America/Chicago'
$$;
revoke all on function private.retention_cutoff(date, integer) from public, anon, authenticated, service_role;

-- How many leads the runs of p_days Central days from p_from would delete under the
-- setting as it is now: 200 a day at most, no day up to the last change, no day that has
-- already run. A count only.
create or replace function private.retention_ahead(p_from date, p_days integer)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer;
  v_changed date;
  v_day date;
  v_total integer := 0;
  v_due integer;
begin
  select f.retention_months, f.retention_changed_on into v_months, v_changed from public.firm_settings f where f.id;
  if v_months is null or p_from is null or p_days is null or p_days < 1 then
    return 0;
  end if;
  for i in 0 .. least(p_days, 31) - 1 loop
    v_day := p_from + i;
    continue when v_changed is not null and v_day <= v_changed;
    continue when exists (select 1 from private.retention_run r where r.day = v_day);
    -- The leads due by that day, less those the days before would already have taken.
    select count(*) into v_due from public.leads l where l.created_at < private.retention_cutoff(v_day, v_months);
    v_total := v_total + least(200, greatest(v_due - v_total, 0));
  end loop;
  return v_total;
end;
$$;
revoke all on function private.retention_ahead(date, integer) from public, anon, authenticated, service_role;

-- What an owner sees in Settings, for the Central date p_day: the rule, the next run
-- that may delete (today if the rule has not run today and was not changed today,
-- otherwise tomorrow), how many leads it would delete, and the oldest lead's received
-- time. Counts and dates only.
create or replace function private.retention_preview(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months integer;
  v_changed date;
  v_next date;
begin
  select f.retention_months, f.retention_changed_on into v_months, v_changed from public.firm_settings f where f.id;
  if v_months is not null then
    v_next := case
      when (v_changed is not null and v_changed >= p_day)
        or exists (select 1 from private.retention_run r where r.day = p_day) then p_day + 1
      else p_day
    end;
  end if;
  return jsonb_build_object(
    'months', v_months,
    'changed_on', v_changed,
    'next_day', v_next,
    'next_run', case when v_next is null then 0 else private.retention_ahead(v_next, 1) end,
    'oldest_received', (select min(l.created_at) from public.leads l)
  );
end;
$$;
revoke all on function private.retention_preview(date) from public, anon, authenticated, service_role;

-- ── 5. The run, for a given Central date (the public function passes today) ───────
-- Off, a day not after the last change, or a day that already ran: nothing is deleted.
-- Otherwise the day is claimed first (two runs at the same moment: one deletes), then the
-- oldest leads received before the cutoff, at most 200, are locked and deleted with the
-- reason "retention" for this transaction only. The lead trigger logs each one, with no
-- person (the job has no user). Answers counts only: whether the rule is on, how many
-- went, and how many the next seven runs would take.
create or replace function private.retention_run_for(p_day date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_months integer;
  v_changed date;
  v_n integer := 0;
begin
  if p_day is null then
    raise exception 'a day' using errcode = '22023';
  end if;
  select f.retention_months, f.retention_changed_on into v_months, v_changed from public.firm_settings f where f.id;
  if v_months is null then
    return jsonb_build_object('on', false, 'months', null, 'deleted', 0, 'week', 0);
  end if;
  if v_changed is null or p_day > v_changed then
    insert into private.retention_run (day) values (p_day) on conflict (day) do nothing;
    if found then
      perform set_config('app.delete_reason', 'retention', true);
      delete from public.leads l
      where l.id in (
        select d.id from public.leads d
        where d.created_at < private.retention_cutoff(p_day, v_months)
        order by d.created_at, d.id
        limit 200
        for update
      );
      get diagnostics v_n = row_count;
      perform set_config('app.delete_reason', '', true);
      update private.retention_run set deleted = v_n where day = p_day;
    end if;
  end if;
  return jsonb_build_object('on', true, 'months', v_months, 'deleted', v_n,
                            'week', private.retention_ahead(p_day + 1, 7));
end;
$$;
revoke all on function private.retention_run_for(date) from public, anon, authenticated, service_role;
grant execute on function private.retention_run_for(date) to daily_job;

-- ── 6. Called by the app's /cron/daily route only, with the job's token ───────────
-- With the publishable key (the API role anon). Today is the database's own Central
-- date: the caller cannot choose the day.
create or replace function public.daily_job_retention(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.job_token_ok(p_token) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return private.retention_run_for((now() at time zone 'America/Chicago')::date);
end;
$$;

grant create on schema public to daily_job;
alter function public.daily_job_retention(text) owner to daily_job;
revoke create on schema public from daily_job;
revoke all on function public.daily_job_retention(text) from public, authenticated, service_role;
grant execute on function public.daily_job_retention(text) to anon;

-- ── 7. The owner's setting ────────────────────────────────────────────────────────
-- An owner with a fresh code, or nothing changes (42501, AD001). Off (null), 12, 24 or 36
-- months, or 22023. The same value again changes and logs nothing. Logged by the settings
-- trigger (retention_changed, from and to).
create or replace function public.settings_set_retention(p_months integer)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_owner_fresh_code();
  if p_months is not null and p_months not in (12, 24, 36) then
    raise exception 'off, 12, 24 or 36 months' using errcode = '22023';
  end if;
  update public.firm_settings f
     set retention_months = p_months,
         retention_changed_on = (now() at time zone 'America/Chicago')::date,
         updated_at = now(),
         updated_by = private.staff_uid()
   where f.id and f.retention_months is distinct from p_months;
  return p_months;
end;
$$;

-- The rule and its numbers, for an owner at aal2. Not logged: it holds no client
-- information (counts and dates only).
create or replace function public.settings_retention()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return private.retention_preview((now() at time zone 'America/Chicago')::date);
end;
$$;

grant update (retention_months, retention_changed_on) on table public.firm_settings to firm_admin;
grant execute on function private.retention_preview(date) to firm_admin;

grant create on schema public to firm_admin;
alter function public.settings_set_retention(integer) owner to firm_admin;
alter function public.settings_retention() owner to firm_admin;
revoke create on schema public from firm_admin;
revoke all on function public.settings_set_retention(integer) from public, anon, service_role;
revoke all on function public.settings_retention() from public, anon, service_role;
grant execute on function public.settings_set_retention(integer) to authenticated;
grant execute on function public.settings_retention() to authenticated;
