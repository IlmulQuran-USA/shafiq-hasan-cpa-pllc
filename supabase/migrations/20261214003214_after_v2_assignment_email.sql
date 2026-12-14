-- After v2, item 3: an email when a member gives leads to another person
-- (docs/admin-v2-plan.md P3).
--
-- Expand only: two new functions the app calls instead of admin_assign and admin_bulk.
-- Each does exactly what the old one does (it calls it, so the checks, the lock, the
-- trigger's log rows and the answer's count are the same) and adds what the server
-- needs for one email: the person's sign-in address, the name of who gave the leads
-- (the name the admin shows), how many leads were given, and the lead when it is one.
-- admin_assign and admin_bulk stay as they are: the app that is live during the push
-- keeps working.
--
-- Guarantees:
-- 1. A notice only when leads were newly given to another current member: never for
--    "I'll take it" (the caller themself), never for nobody, never when the leads were
--    already theirs, never for a status-only change.
-- 2. At most one notice per person in 10 minutes, decided here (a row per person, its
--    time changed only when 10 minutes have passed; two at once wait on that row).
-- 3. The notice holds no lead data: an address, a name, a count and at most one lead id.
--    The address comes from auth.users through a postgres-owned helper that checks the
--    caller itself and that only lead_admin may run. Nothing else changes in Auth.
-- 4. The assignment never depends on the email: the notice is computed after it, and
--    the app sends the email after the call returns.

-- ── 1. When each person was last emailed ──────────────────────────────────────────
create table if not exists private.assign_email_sent (
  person uuid primary key,
  sent_at timestamptz not null default now()
);
alter table private.assign_email_sent enable row level security;
revoke all on table private.assign_email_sent from public, anon, authenticated, service_role;

-- ── 2. The notice (postgres-owned: it reads auth.users) ───────────────────────────
-- Null when no email is due. Checks the caller itself (the firm's sign-in rule), so it
-- is safe even though its only caller is lead_admin's functions.
create or replace function private.assign_notice(p_person uuid, p_count integer, p_lead uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.staff_uid();
  v_email text;
  v_by text;
begin
  if not public.is_staff_mfa() then
    raise exception 'staff only' using errcode = '42501';
  end if;
  if p_person is null or p_person = v_me or coalesce(p_count, 0) < 1 then
    return null;
  end if;
  select nullif(btrim(u.email), '') into v_email
  from public.staff s join auth.users u on u.id = s.user_id
  where s.user_id = p_person;
  if v_email is null then
    return null;
  end if;
  insert into private.assign_email_sent as a (person, sent_at) values (p_person, now())
  on conflict (person) do update set sent_at = excluded.sent_at
    where a.sent_at <= now() - interval '10 minutes';
  if not found then
    return null;
  end if;
  select coalesce(p.full_name, s.full_name) into v_by
  from public.staff s left join public.people p on p.user_id = s.user_id
  where s.user_id = v_me;
  return jsonb_build_object(
    'email', v_email,
    'by', v_by,
    'count', p_count,
    'lead', case when p_count = 1 then p_lead end
  );
end;
$$;
revoke all on function private.assign_notice(uuid, integer, uuid) from public, anon, authenticated, service_role;

-- ── 3. The two assignments with their notice (owned by lead_admin) ────────────────
-- Person of one or more leads: admin_assign, and the notice for the leads it changed.
create or replace function public.admin_assign_notify(p_ids uuid[], p_person uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_changed uuid[];
  v_n integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- The same first refusal as admin_assign.
  if p_person is not null and not exists (select 1 from public.staff s where s.user_id = p_person) then
    raise exception 'not a current member' using errcode = '22023';
  end if;
  perform private.lock_leads(p_ids);
  select coalesce(array_agg(l.id order by l.id), '{}') into v_changed
  from public.leads l
  where l.id = any(p_ids) and l.assigned_to is distinct from p_person;
  v_n := public.admin_assign(p_ids, p_person);
  return jsonb_build_object(
    'n', v_n,
    'notice', private.assign_notice(p_person, cardinality(v_changed), v_changed[1])
  );
end;
$$;

-- Several leads at once: admin_bulk, and the notice when it gave leads to someone.
create or replace function public.admin_bulk_notify(
  p_ids uuid[],
  p_status public.lead_status default null,
  p_outcome public.lead_outcome default null,
  p_person uuid default null,
  p_unassign boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_changed uuid[] := '{}';
  v_n integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_person is not null and not coalesce(p_unassign, false) then
    perform private.lock_leads(p_ids);
    select coalesce(array_agg(l.id order by l.id), '{}') into v_changed
    from public.leads l
    where l.id = any(p_ids) and l.assigned_to is distinct from p_person;
  end if;
  v_n := public.admin_bulk(p_ids, p_status, p_outcome, p_person, p_unassign);
  return jsonb_build_object(
    'n', v_n,
    'notice', case when p_person is not null and not coalesce(p_unassign, false)
                   then private.assign_notice(p_person, cardinality(v_changed), v_changed[1]) end
  );
end;
$$;

-- ── 4. Owners and rights ──────────────────────────────────────────────────────────
grant execute on function private.assign_notice(uuid, integer, uuid) to lead_admin;

grant create on schema public to lead_admin;
alter function public.admin_assign_notify(uuid[], uuid) owner to lead_admin;
alter function public.admin_bulk_notify(uuid[], public.lead_status, public.lead_outcome, uuid, boolean) owner to lead_admin;
revoke create on schema public from lead_admin;

revoke all on function public.admin_assign_notify(uuid[], uuid) from public, anon, service_role;
revoke all on function public.admin_bulk_notify(uuid[], public.lead_status, public.lead_outcome, uuid, boolean)
  from public, anon, service_role;
grant execute on function public.admin_assign_notify(uuid[], uuid) to authenticated;
grant execute on function public.admin_bulk_notify(uuid[], public.lead_status, public.lead_outcome, uuid, boolean)
  to authenticated;
