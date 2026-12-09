-- Phase 5: staff admin access (docs/05-DATABASE.md "Access rules").
--
-- What this migration guarantees:
-- 1. No lead is read without MFA: staff have no right on `leads` at all. They read and
--    change leads only through the admin_* functions below, which refuse unless
--    public.is_staff_mfa() is true (staff row + aal2 + a live session).
-- 2. No read without a log row: each admin_* function writes its audit_log row in the
--    same transaction as the read. A failed log means no data.
-- 3. No forged or skipped log rows: staff cannot insert, update or delete audit_log;
--    rows are written only by the functions (user id from the signed JWT) and by a
--    trigger on every change to `leads`.
-- 4. Staff can change only `status` and `staff_note` (a column grant on the functions'
--    owner, lead_admin, so even a bug in a function cannot change anything else).
-- 5. The form's server key (service_role) can insert a lead and nothing else.
--
-- The applied migration 20261207123859_init_leads.sql is not edited.
-- Every statement can run again without harm (if not exists / or replace / if exists).

-- ── 1. Start from zero ────────────────────────────────────────────────────────────
revoke all on table public.leads, public.staff, public.audit_log from anon, authenticated, service_role;
revoke all on sequence public.audit_log_id_seq from anon, authenticated, service_role;

-- The lead forms (src/lib/forms/store.ts): insert without RETURNING needs insert only.
grant insert on table public.leads to service_role;
-- Signed-in users may read their own staff row (RLS policy "staff can read own row").
grant select on table public.staff to authenticated;

-- Future tables and sequences created by postgres in public get no rights for the API
-- roles until a migration grants them explicitly. Functions are different: Postgres
-- itself gives every new function EXECUTE to PUBLIC, and a per-schema default cannot
-- take that away (a global one would also strip extension functions). So every
-- migration revokes it for each new function, as below, and
-- tests/db/access.test.ts lists exactly which functions the API roles can run.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;

-- The old staff policies on leads and audit_log: the API roles no longer have the
-- table rights they applied to.
drop policy if exists "staff can read leads" on public.leads;
drop policy if exists "staff can update leads" on public.leads;
drop policy if exists "staff can read audit log" on public.audit_log;
drop policy if exists "staff can write audit log" on public.audit_log;

-- ── 2. Tables ─────────────────────────────────────────────────────────────────────
alter table public.leads drop constraint if exists leads_staff_note_length;
alter table public.leads add constraint leads_staff_note_length check (char_length(staff_note) <= 2000);

-- Status filter + newest first, 25 rows a page (docs/00-PERFORMANCE.md).
create index if not exists leads_status_created_at_idx on public.leads (status, created_at desc, id desc);
drop index if exists public.leads_status_idx;

alter table public.audit_log add column if not exists detail jsonb not null default '{}'::jsonb;
alter table public.audit_log drop constraint if exists audit_log_action_check;
alter table public.audit_log add constraint audit_log_action_check check (
  action in ('view_list', 'view_lead', 'export', 'view_audit', 'status_changed', 'note_changed', 'deleted')
);
create index if not exists audit_log_at_idx on public.audit_log (at desc, id desc);
create index if not exists audit_log_lead_idx on public.audit_log (lead_id, at desc);

-- ── 3. Who is staff with MFA ──────────────────────────────────────────────────────
-- Same rule as before, plus: the session in the JWT must still exist. Signing out
-- deletes the session row, so access ends at once instead of when the token expires.
create or replace function public.is_staff_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (select 1 from public.staff s where s.user_id = (select auth.uid()))
     and exists (
           select 1 from auth.sessions a
           where a.id::text = (select auth.jwt() ->> 'session_id')
             and a.user_id = (select auth.uid())
             and (a.not_after is null or a.not_after > now())
             -- D5: a sign-in lasts 8 hours at most, also for a token used outside
             -- the website (the app checks the same limit: src/lib/admin/access.ts).
             and a.created_at > now() - interval '8 hours'
         );
$$;
revoke all on function public.is_staff_mfa() from public, anon, service_role;
grant execute on function public.is_staff_mfa() to authenticated;

-- A schema the Data API does not expose, for helpers the API must not call.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

-- The signed-in user's id, for the functions owned by lead_admin (which has no right
-- on the auth schema).
create or replace function private.staff_uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select auth.uid() $$;
revoke all on function private.staff_uid() from public, anon, authenticated, service_role;

-- ── 4. The owner of the admin functions ───────────────────────────────────────────
-- Not postgres: postgres owns the tables and bypasses RLS. lead_admin cannot log in,
-- does not bypass RLS, and holds only the rights the admin needs. RLS still applies
-- inside the functions.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'lead_admin') then
    create role lead_admin nologin noinherit;
  end if;
end
$$;
-- postgres must be able to SET ROLE lead_admin to make it a function owner (PG 16+).
grant lead_admin to postgres;

grant usage on schema public to lead_admin;
grant usage on schema private to lead_admin;
grant execute on function public.is_staff_mfa() to lead_admin;
grant execute on function private.staff_uid() to lead_admin;
grant select on table public.leads to lead_admin;
grant update (status, staff_note) on table public.leads to lead_admin;
grant select on table public.staff to lead_admin;
grant select, insert on table public.audit_log to lead_admin;

drop policy if exists "admin reads leads" on public.leads;
create policy "admin reads leads" on public.leads
  for select to lead_admin using ((select public.is_staff_mfa()));
drop policy if exists "admin updates leads" on public.leads;
create policy "admin updates leads" on public.leads
  for update to lead_admin
  using ((select public.is_staff_mfa())) with check ((select public.is_staff_mfa()));
drop policy if exists "admin reads staff" on public.staff;
create policy "admin reads staff" on public.staff
  for select to lead_admin using ((select public.is_staff_mfa()));
drop policy if exists "admin reads audit log" on public.audit_log;
create policy "admin reads audit log" on public.audit_log
  for select to lead_admin using ((select public.is_staff_mfa()));
drop policy if exists "admin writes own audit rows" on public.audit_log;
create policy "admin writes own audit rows" on public.audit_log
  for insert to lead_admin
  with check ((select public.is_staff_mfa()) and user_id = (select private.staff_uid()));

-- ── 5. The admin functions (the only way staff reach a lead) ──────────────────────
-- security definer + owner lead_admin; search_path empty; volatile (they write the log).

create or replace function public.admin_list_leads(p_status public.lead_status default null, p_page integer default 1)
returns table (
  id uuid, created_at timestamptz, form text, first_name text, last_name text, company text,
  email text, phone text, service text, status public.lead_status, total bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_total bigint;
  v_rows integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select count(*) into v_total from public.leads l where p_status is null or l.status = p_status;
  return query
    select l.id, l.created_at, l.form, l.first_name, l.last_name, l.company,
           l.email, l.phone, l.service, l.status, v_total
    from public.leads l
    where p_status is null or l.status = p_status
    order by l.created_at desc, l.id desc
    limit 25 offset (v_page - 1) * 25;
  get diagnostics v_rows = row_count;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_list',
          jsonb_build_object('status', p_status, 'page', v_page, 'rows', v_rows));
end;
$$;

-- One lead and its history (newest 100 rows of the log for it), read together with
-- the log row for the view: one call, one transaction, no read without a log row.
-- Null when there is no such lead (and nothing is logged).
drop function if exists public.admin_get_lead(uuid);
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
        select a.at, a.action, a.detail, a.id, s.full_name
        from public.audit_log a
        left join public.staff s on s.user_id = a.user_id
        where a.lead_id = p_id
        order by a.at desc, a.id desc
        limit 100
      ) h
    ), '[]'::jsonb)
  );
end;
$$;

-- Changes are logged by the trigger below, for every path (this function, or the
-- owner's SQL editor).
create or replace function public.admin_update_lead(p_id uuid, p_status public.lead_status, p_staff_note text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_found integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.leads l
     set status = p_status,
         staff_note = nullif(btrim(p_staff_note), '')
   where l.id = p_id;
  get diagnostics v_found = row_count;
  return v_found > 0;
end;
$$;

create or replace function public.admin_export_leads(p_status public.lead_status default null)
returns setof public.leads
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select * from public.leads l
    where p_status is null or l.status = p_status
    order by l.created_at desc, l.id desc;
  get diagnostics v_rows = row_count;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'export', jsonb_build_object('status', p_status, 'rows', v_rows));
end;
$$;

-- An earlier draft of this file read a lead's history in a separate, unlogged
-- function; admin_get_lead now returns it with the logged view.
drop function if exists public.admin_lead_history(uuid);


-- The whole log (/admin/audit), 50 rows a page. Reading it is logged too.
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
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select count(*) into v_total from public.audit_log;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_audit', jsonb_build_object('page', v_page));
  return query
    select a.at, a.action, a.detail, a.lead_id, s.full_name, v_total + 1
    from public.audit_log a
    left join public.staff s on s.user_id = a.user_id
    order by a.at desc, a.id desc
    limit 50 offset (v_page - 1) * 50;
end;
$$;

-- A new owner needs CREATE on the function's schema at the moment of the change
-- (Supabase's postgres role is not a superuser). It is granted only for these five
-- statements and taken back at once; ownership is not checked again later.
grant create on schema public to lead_admin;
alter function public.admin_list_leads(public.lead_status, integer) owner to lead_admin;
alter function public.admin_get_lead(uuid) owner to lead_admin;
alter function public.admin_update_lead(uuid, public.lead_status, text) owner to lead_admin;
alter function public.admin_export_leads(public.lead_status) owner to lead_admin;
alter function public.admin_audit(integer) owner to lead_admin;
revoke create on schema public from lead_admin;

revoke all on function public.admin_list_leads(public.lead_status, integer) from public, anon, service_role;
revoke all on function public.admin_get_lead(uuid) from public, anon, service_role;
revoke all on function public.admin_update_lead(uuid, public.lead_status, text) from public, anon, service_role;
revoke all on function public.admin_export_leads(public.lead_status) from public, anon, service_role;
revoke all on function public.admin_audit(integer) from public, anon, service_role;
grant execute on function public.admin_list_leads(public.lead_status, integer) to authenticated;
grant execute on function public.admin_get_lead(uuid) to authenticated;
grant execute on function public.admin_update_lead(uuid, public.lead_status, text) to authenticated;
grant execute on function public.admin_export_leads(public.lead_status) to authenticated;
grant execute on function public.admin_audit(integer) to authenticated;

-- ── 6. Every change to a lead is logged ───────────────────────────────────────────
-- Owned by postgres (writes past RLS). The user id is the signed-in staff member, or
-- null for a change made outside the admin (the dashboard's SQL editor). The note's
-- text is not copied into the log.
create or replace function private.log_lead_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_log (user_id, action, lead_id) values (auth.uid(), 'deleted', old.id);
    return old;
  end if;
  if new.status is distinct from old.status then
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'status_changed', new.id,
            jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.staff_note is distinct from old.staff_note then
    insert into public.audit_log (user_id, action, lead_id) values (auth.uid(), 'note_changed', new.id);
  end if;
  return new;
end;
$$;
revoke all on function private.log_lead_change() from public, anon, authenticated, service_role;

drop trigger if exists leads_audit_change on public.leads;
create trigger leads_audit_change
  after update or delete on public.leads
  for each row execute function private.log_lead_change();
