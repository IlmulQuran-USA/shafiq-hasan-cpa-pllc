-- After v2, item 1: lead numbers in the Monday record email (docs/admin-v2-plan.md P1).
--
-- Expand only: two new functions and one grant to run one of them. No table, column,
-- policy or existing function changes, and no row is written. The app that is live
-- while this is pushed never calls anything here. The whole file is one transaction.
--
-- What this migration guarantees:
-- 1. Numbers only. The answer holds counts and two dates: never a name, an email
--    address, a phone number, a company or any text from a lead or a note.
-- 2. The same definitions as the Dashboard (20261211205529_admin_v2_dashboard.sql):
--    - received last week: leads created from Monday 00:00 to Sunday 24:00 of the week
--      before (Central time), spam not counted (the "All leads" card);
--    - of those, still New: their status is 'new' now;
--    - New for more than one business day: status 'new' and received before the instant
--      the app computes from the firm's office hours and closed days (8 office hours
--      back, C11; the database only compares, as for the Dashboard);
--    - follow-ups overdue: a follow-up date before today (Central), not closed or spam;
--    - no person: no one assigned, not closed or spam.
-- 3. Only the daily job's own path: the public function checks the job's token exactly
--    as run_daily_job does (private.job_token_ok, unchanged). The job's role gets no
--    right on any table: it may only run the one postgres-owned function that counts.
-- 4. Only on a Monday (Central) whose record email has not gone out yet; on any other
--    day, or once the day is marked, the answer is null and nothing is counted.

-- ── 1. The counts (postgres-owned: the job's role has no right on leads) ──────────
create or replace function private.weekly_lead_numbers(p_day date, p_new_before timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as (
    select (p_day - 7)::timestamp at time zone 'America/Chicago' as a,
           p_day::timestamp at time zone 'America/Chicago' as b
  )
  select jsonb_build_object(
    'week', jsonb_build_object('from', p_day - 7, 'to', p_day - 1),
    'received', (select count(*) from public.leads l, w
                 where l.created_at >= w.a and l.created_at < w.b and l.status <> 'spam'),
    'still_new', (select count(*) from public.leads l, w
                  where l.created_at >= w.a and l.created_at < w.b and l.status = 'new'),
    'new_late', (select count(*) from public.leads l
                 where l.status = 'new' and l.created_at < p_new_before),
    'overdue', (select count(*) from public.leads l
                where l.follow_up_on < p_day and l.status not in ('closed', 'spam')),
    'unassigned', (select count(*) from public.leads l
                   where l.assigned_to is null and l.status not in ('closed', 'spam'))
  )
$$;
revoke all on function private.weekly_lead_numbers(date, timestamptz) from public, anon, authenticated, service_role;
grant execute on function private.weekly_lead_numbers(date, timestamptz) to daily_job;

-- ── 2. The day's numbers, for a given Central date (the tests pass a Monday) ──────
-- Null unless the day is a Monday whose email has not gone out (the same rule as the
-- fingerprints in private.daily_job_for). The New cutoff must be a real instant from
-- the last 61 days (8 office hours back, holidays included; the app looks back at most
-- 60 days, src/lib/admin/business-time.ts), never in the future.
create or replace function private.daily_job_numbers_for(p_day date, p_new_before timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_day is null or p_new_before is null
     or p_new_before > now() + interval '1 minute'
     or p_new_before < now() - interval '61 days' then
    raise exception 'bad cutoff' using errcode = '22023';
  end if;
  if extract(isodow from p_day) <> 1
     or exists (select 1 from private.chain_email_sent s where s.day = p_day) then
    return null;
  end if;
  return private.weekly_lead_numbers(p_day, p_new_before);
end;
$$;
revoke all on function private.daily_job_numbers_for(date, timestamptz) from public, anon, authenticated, service_role;

grant create on schema private to daily_job;
alter function private.daily_job_numbers_for(date, timestamptz) owner to daily_job;
revoke create on schema private from daily_job;

-- ── 3. Called by the app's /cron/daily route only, with the job's token ───────────
-- With the publishable key (the API role anon), on the Monday run, after run_daily_job
-- has answered that the email is due. Today is the database's own Central date: the
-- caller cannot choose the day.
create or replace function public.daily_job_lead_numbers(p_token text, p_new_before timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.job_token_ok(p_token) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return private.daily_job_numbers_for((now() at time zone 'America/Chicago')::date, p_new_before);
end;
$$;

grant create on schema public to daily_job;
alter function public.daily_job_lead_numbers(text, timestamptz) owner to daily_job;
revoke create on schema public from daily_job;
revoke all on function public.daily_job_lead_numbers(text, timestamptz) from public, authenticated, service_role;
grant execute on function public.daily_job_lead_numbers(text, timestamptz) to anon;
