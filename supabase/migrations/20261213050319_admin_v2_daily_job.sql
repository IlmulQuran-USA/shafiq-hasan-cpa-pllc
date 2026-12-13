-- Admin v2, Stage 8 (part 1 of 2): the daily job (docs/admin-v2-plan.md B, L1, G6) and
-- the fingerprint lookup on the Audit log page.
--
-- Expand only: new tables, one new role, new functions. Nothing that exists changes, and
-- the app that is live while this is pushed never calls anything here. The whole file
-- is one transaction.
--
-- What this migration guarantees:
-- 1. One scheduled job a day (Vercel Cron calls /cron/daily). It deletes the visitor
--    codes and salts of earlier days (Central time), so a visitor's daily code lives at
--    most until the next morning's run (and, as before, until the first page view of the
--    next day, whichever comes first). On Mondays (Central time) it gives the app the
--    newest fingerprint and entry number of the log's chain and of the notes' chain (L1),
--    for one email. No lead data and no personal data leaves the database.
-- 2. Only the holder of the job's token gets an answer: the database keeps the token's
--    SHA-256 only (private.job_token, empty until the owner stores it), as record_visit
--    does (L7). The token is Vercel's own CRON_SECRET, which Vercel sends with its cron
--    call; the app never reads it. A wrong or missing token is refused (42501).
-- 3. Running it twice on one day changes nothing the second time and asks for one email:
--    the email is due only while the day has no "sent" mark, and the app marks the day
--    after Resend accepted the email (with the day as Resend's idempotency key, so even
--    two runs at the same moment send one email).
-- 4. The job reads the two chains' heads only; it writes nothing to the log or the notes
--    and changes no chain.
-- 5. The owner's Audit log page can show the fingerprint of any entry and any note by
--    number, to compare with an emailed one. Owner only, logged as view_audit.

-- ── 1. The token's hash and the days the email went out ────────────────────────────
-- One row. Empty until the owner stores the hash (pull request, "Owner steps").
create table if not exists private.job_token (
  id boolean primary key default true check (id),
  token_hash bytea not null check (length(token_hash) = 32),
  set_at timestamptz not null default now()
);
alter table private.job_token enable row level security;
revoke all on table private.job_token from public, anon, authenticated, service_role;

-- One row per Monday whose email Resend accepted. No content: the day and the time.
create table if not exists private.chain_email_sent (
  day date primary key,
  sent_at timestamptz not null default now()
);
alter table private.chain_email_sent enable row level security;
revoke all on table private.chain_email_sent from public, anon, authenticated, service_role;

-- ── 2. The chains' heads, for the job only ─────────────────────────────────────────
-- postgres-owned (private.log_chain has no policy for any other role), callable only by
-- the job's role. The newest entry number and its fingerprint, for the log and for the
-- notes; no row content.
create or replace function private.chain_heads()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'audit', (select jsonb_build_object('seq', c.seq, 'head', encode(c.head, 'hex'))
              from private.log_chain c where c.log = 'audit_log'),
    'notes', (select jsonb_build_object('seq', c.seq, 'head', encode(c.head, 'hex'))
              from private.log_chain c where c.log = 'lead_notes')
  )
$$;
revoke all on function private.chain_heads() from public, anon, authenticated, service_role;

-- ── 3. The job's role (C0) ────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'daily_job') then
    create role daily_job nologin noinherit;
  end if;
end
$$;
-- postgres must be able to SET ROLE daily_job to make it a function owner (PG 16+).
grant daily_job to postgres;

grant usage on schema public to daily_job;
grant usage on schema private to daily_job;
grant execute on function private.chain_heads() to daily_job;
grant select on table private.job_token to daily_job;
grant select, insert on table private.chain_email_sent to daily_job;
grant select, delete on table private.visit_salt to daily_job;
grant select, delete on table private.visitors_today to daily_job;

drop policy if exists "job reads the token hash" on private.job_token;
create policy "job reads the token hash" on private.job_token for select to daily_job using (true);
drop policy if exists "job reads the sent days" on private.chain_email_sent;
create policy "job reads the sent days" on private.chain_email_sent for select to daily_job using (true);
drop policy if exists "job marks a sent day" on private.chain_email_sent;
create policy "job marks a sent day" on private.chain_email_sent for insert to daily_job with check (true);
drop policy if exists "job reads past salts" on private.visit_salt;
create policy "job reads past salts" on private.visit_salt for select to daily_job using (true);
drop policy if exists "job deletes past salts" on private.visit_salt;
create policy "job deletes past salts" on private.visit_salt for delete to daily_job using (true);
drop policy if exists "job reads past people" on private.visitors_today;
create policy "job reads past people" on private.visitors_today for select to daily_job using (true);
drop policy if exists "job deletes past people" on private.visitors_today;
create policy "job deletes past people" on private.visitors_today for delete to daily_job using (true);

-- ── 4. The job ───────────────────────────────────────────────────────────────────
-- The token check, shared by both public functions. Refused (42501) without the token.
create or replace function private.job_token_ok(p_token text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_token is not null and length(p_token) between 32 and 128
     and exists (select 1 from private.job_token t where t.token_hash = sha256(convert_to(p_token, 'UTF8')))
$$;
revoke all on function private.job_token_ok(text) from public, anon, authenticated, service_role;
grant execute on function private.job_token_ok(text) to daily_job;

-- The day's work for a given Central date (the public function passes today; the tests
-- pass a Monday). Deletes the codes and salts of earlier days; on a Monday whose email
-- has not gone out, answers with the two heads.
create or replace function private.daily_job_for(p_day date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_codes integer;
  v_salts integer;
  v_due boolean;
begin
  delete from private.visitors_today where day < p_day;
  get diagnostics v_codes = row_count;
  delete from private.visit_salt where day < p_day;
  get diagnostics v_salts = row_count;
  v_due := extract(isodow from p_day) = 1
           and not exists (select 1 from private.chain_email_sent s where s.day = p_day);
  return jsonb_build_object(
    'day', p_day,
    'deleted', jsonb_build_object('codes', v_codes, 'salts', v_salts),
    'email', case when v_due then private.chain_heads() end
  );
end;
$$;
revoke all on function private.daily_job_for(date) from public, anon, authenticated, service_role;

grant create on schema private to daily_job;
alter function private.daily_job_for(date) owner to daily_job;
alter function private.job_token_ok(text) owner to daily_job;
revoke create on schema private from daily_job;

-- Called by the app's /cron/daily route only, with the publishable key (the API role
-- anon) and the bearer token Vercel's cron call carries. Today is the database's own
-- Central date: the caller cannot choose the day.
create or replace function public.run_daily_job(p_token text)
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
  return private.daily_job_for((now() at time zone 'America/Chicago')::date);
end;
$$;

-- After Resend accepted the Monday email: the day is marked, so a second run that day
-- asks for no email. Only today (Central) can be marked; marking twice changes nothing.
create or replace function public.daily_job_email_sent(p_token text, p_day date)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.job_token_ok(p_token) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_day is distinct from (now() at time zone 'America/Chicago')::date then
    raise exception 'only today can be marked' using errcode = '22023';
  end if;
  insert into private.chain_email_sent (day) values (p_day) on conflict (day) do nothing;
  return true;
end;
$$;

grant create on schema public to daily_job;
alter function public.run_daily_job(text) owner to daily_job;
alter function public.daily_job_email_sent(text, date) owner to daily_job;
revoke create on schema public from daily_job;
revoke all on function public.run_daily_job(text) from public, authenticated, service_role;
revoke all on function public.daily_job_email_sent(text, date) from public, authenticated, service_role;
grant execute on function public.run_daily_job(text) to anon;
grant execute on function public.daily_job_email_sent(text, date) to anon;

-- ── 5. The fingerprint of one entry or one note (the Audit log page) ──────────────
-- postgres-owned: a note of a deleted lead keeps its place in private.lead_note_gone,
-- which has no policy for any other role. The fingerprint only, never the content.
create or replace function private.chain_entry(p_log text, p_seq bigint)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_log
    when 'audit_log' then (select encode(a.hash, 'hex') from public.audit_log a where a.chain_seq = p_seq)
    when 'lead_notes' then coalesce(
      (select encode(n.hash, 'hex') from public.lead_notes n where n.chain_seq = p_seq),
      (select encode(g.hash, 'hex') from private.lead_note_gone g where g.chain_seq = p_seq))
  end
$$;
revoke all on function private.chain_entry(text, bigint) from public, anon, authenticated, service_role;
grant execute on function private.chain_entry(text, bigint) to lead_admin;

-- Owner only, with the sign-in rule and MFA (is_owner_mfa). Logged as view_audit with
-- the numbers asked for, in the same transaction. A number that is not in the chain
-- answers null for it.
create or replace function public.admin_chain_entry(p_entry bigint default null, p_note bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (p_entry is null and p_note is null) or p_entry < 1 or p_note < 1 then
    raise exception 'an entry or note number from 1' using errcode = '22023';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_audit', jsonb_build_object('fingerprint', jsonb_strip_nulls(
    jsonb_build_object('entry', p_entry, 'note', p_note))));
  return jsonb_build_object(
    'entry', case when p_entry is not null then jsonb_build_object('seq', p_entry, 'head', private.chain_entry('audit_log', p_entry)) end,
    'note', case when p_note is not null then jsonb_build_object('seq', p_note, 'head', private.chain_entry('lead_notes', p_note)) end
  );
end;
$$;

grant create on schema public to lead_admin;
alter function public.admin_chain_entry(bigint, bigint) owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_chain_entry(bigint, bigint) from public, anon, service_role;
grant execute on function public.admin_chain_entry(bigint, bigint) to authenticated;
