-- Admin v2, Stage 4: delete and export, owner only (docs/admin-v2-plan.md C6, C7, F, L2,
-- L4, L10; checklist A rows RO3, RO4, 3.1 to 3.3).
--
-- What this migration guarantees:
-- 1. Only an owner deletes leads: one or several (30 at most), with a reason of 10 to 300
--    characters, and with an authenticator code entered in the last 5 minutes (L2). The
--    database checks the owner twice: in admin_delete_leads and in a delete policy for
--    lead_admin. A lead's notes go with it (N-D5); their places stay in the notes' chain.
-- 2. Every delete is logged by the trigger, from every path: which lead (its id, form and
--    received date), who, when, why, and how many notes went with it. Never a name,
--    email, phone or message. A delete outside the admin is logged with no person and no
--    reason.
-- 3. Only an owner exports leads (C7), by the Leads page's own search, filters and view,
--    with a reason (L4) and a fresh code (L2). The export is logged with the filters, the
--    row count and the reason, in the same transaction as the read.
-- 4. The owner can download the Audit log as a CSV file (L10), by the page's filters,
--    with a fresh code; logged with its own action, audit_downloaded ("Downloaded the
--    Audit log"). An export of leads stays 'export'.
-- 5. "A fresh code" is read from the signed token itself: Supabase Auth writes the time
--    of each authenticator check into the token's `amr` list, and a new check (the code
--    typed into the dialog) issues a token with the new time. Nothing in the request can
--    claim it.
--
-- Expand only. The app that is live while this is pushed keeps working until its pull
-- request is merged. Its functions keep their names, arguments and answers;
-- admin_export_leads (the live Export button) is now refused to staff, as C7 asks, and
-- still serves an owner. admin_leads gives the same answers; its search, filters and
-- view now come from private.matching_leads, which the new export shares.
-- The applied migrations are not edited. The whole file is one transaction.

-- ── 1. A code from the last 5 minutes (L2) ─────────────────────────────────────────
-- True when the token's `amr` list has an authenticator check (totp) from the last
-- 5 minutes. A time in the future (more than a minute of clock difference) does not count.
create or replace function private.fresh_code()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements(
           case when jsonb_typeof((select auth.jwt()) -> 'amr') = 'array'
                then (select auth.jwt()) -> 'amr' else '[]'::jsonb end) e
    where e ->> 'method' = 'totp'
      and jsonb_typeof(e -> 'timestamp') = 'number'
      and (e ->> 'timestamp')::numeric between extract(epoch from now()) - 300
                                            and extract(epoch from now()) + 60
  );
$$;
revoke all on function private.fresh_code() from public, anon, authenticated, service_role;
grant execute on function private.fresh_code() to lead_admin;

-- An owner with a fresh code, or nothing happens: 42501 for anyone else, AD001 for an
-- owner whose last code is older than 5 minutes (the screen then asks for a new one).
create or replace function private.require_owner_fresh_code()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not private.fresh_code() then
    raise exception 'enter a new code from the authenticator app' using errcode = 'AD001';
  end if;
end;
$$;
revoke all on function private.require_owner_fresh_code() from public, anon, authenticated, service_role;
grant execute on function private.require_owner_fresh_code() to lead_admin;

-- A reason (delete, export): trimmed, 10 to 300 characters, or 22023.
create or replace function private.reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v) < 10 or char_length(v) > 300 then
    raise exception 'a reason of 10 to 300 characters' using errcode = '22023';
  end if;
  return v;
end;
$$;
revoke all on function private.reason(text) from public, anon, authenticated, service_role;
grant execute on function private.reason(text) to lead_admin;

-- ── 2. The Leads page's search, filters and view, shared by the table and the export ──
-- The ids of the leads that match. Runs as its caller (lead_admin, inside the functions
-- below), so the read policies apply. A bad value is 22023, before anything is read.
create or replace function private.matching_leads(
  p_search text,
  p_status public.lead_status,
  p_form text,
  p_service text,
  p_person uuid,
  p_unassigned boolean,
  p_from date,
  p_to date,
  p_view text
)
returns setof uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_me uuid := private.staff_uid();
  v_today date := private.firm_today();
  v_week timestamptz := (date_trunc('week', now() at time zone 'America/Chicago') at time zone 'America/Chicago');
  v_view text := coalesce(p_view, 'all');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_digits text;
  v_from timestamptz := (p_from::timestamp at time zone 'America/Chicago');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'America/Chicago');
begin
  if v_view not in ('all', 'mine', 'unassigned', 'overdue', 'booked_week')
     or (p_form is not null and p_form not in ('contact', 'home', 'callback'))
     or char_length(coalesce(p_service, '')) > 200
     or char_length(coalesce(v_search, '')) > 100
     or (p_person is not null and coalesce(p_unassigned, false))
     or (p_from is not null and p_to is not null and p_from > p_to) then
    raise exception 'bad filter' using errcode = '22023';
  end if;
  if v_search is not null then
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_digits := regexp_replace(v_search, '\D', '', 'g');
    if char_length(v_digits) < 3 then
      v_digits := null;
    elsif char_length(v_digits) > 10 then
      v_digits := right(v_digits, 10);
    end if;
  end if;
  return query
  select l.id
  from public.leads l
  where (p_status is null or l.status = p_status)
    and (p_form is null or l.form = p_form)
    and (p_service is null or l.service = p_service)
    and (p_person is null or l.assigned_to = p_person)
    and (not coalesce(p_unassigned, false) or l.assigned_to is null)
    and (v_from is null or l.created_at >= v_from)
    and (v_to is null or l.created_at < v_to)
    and (v_search is null
         or (l.first_name || ' ' || coalesce(l.last_name, '')) ilike v_like
         or l.email ilike v_like
         or l.company ilike v_like
         or (v_digits is not null and l.phone_digits like '%' || v_digits || '%'))
    and case v_view
          when 'mine' then l.assigned_to is not distinct from v_me
          when 'unassigned' then l.assigned_to is null and l.status not in ('closed', 'spam')
          when 'overdue' then l.follow_up_on < v_today and l.status not in ('closed', 'spam')
          when 'booked_week' then l.status = 'booked' and exists (
            select 1 from public.audit_log a
            where a.lead_id = l.id and a.action = 'status_changed' and a.detail ->> 'to' = 'booked' and a.at >= v_week)
          else true
        end;
end;
$$;
revoke all on function private.matching_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text) from public, anon, authenticated, service_role;
grant execute on function private.matching_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text) to lead_admin;

-- The Leads table, unchanged in what it answers and logs; its filter is the one above.
create or replace function public.admin_leads(
  p_search text default null,
  p_status public.lead_status default null,
  p_form text default null,
  p_service text default null,
  p_person uuid default null,
  p_unassigned boolean default false,
  p_from date default null,
  p_to date default null,
  p_view text default null,
  p_sort text default 'received',
  p_dir text default 'desc',
  p_page integer default 1,
  p_size integer default 20
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.staff_uid();
  v_today date := private.firm_today();
  v_page integer := coalesce(p_page, 1);
  v_size integer := coalesce(p_size, 20);
  v_sort text := coalesce(p_sort, 'received');
  v_dir text := coalesce(p_dir, 'desc');
  v_view text := coalesce(p_view, 'all');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_total bigint;
  v_rows jsonb;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_size not in (10, 20, 30)
     or v_page < 1 or v_page > 100000
     or v_sort not in ('received', 'name', 'status', 'follow_up', 'person')
     or v_dir not in ('asc', 'desc') then
    raise exception 'bad filter' using errcode = '22023';
  end if;

  with f as (
    select l.id, l.created_at, l.form, l.first_name, l.last_name, l.company, l.email, l.phone, l.service,
           l.status, l.outcome, l.assigned_to, p.full_name as assignee, l.follow_up_on, l.email_norm, l.phone_digits
    from public.leads l
    left join public.people p on p.user_id = l.assigned_to
    -- The search, filters and view: the same rule as the export (private.matching_leads).
    where l.id in (select private.matching_leads(p_search, p_status, p_form, p_service, p_person, p_unassigned,
                                                   p_from, p_to, p_view))
  ),
  o as (
    select f.*, row_number() over (
             order by
               case when v_sort = 'received' and v_dir = 'asc' then f.created_at end asc,
               case when v_sort = 'received' and v_dir = 'desc' then f.created_at end desc,
               case when v_sort = 'name' and v_dir = 'asc' then lower(f.first_name || ' ' || coalesce(f.last_name, '')) end asc,
               case when v_sort = 'name' and v_dir = 'desc' then lower(f.first_name || ' ' || coalesce(f.last_name, '')) end desc,
               case when v_sort = 'status' and v_dir = 'asc' then f.status end asc,
               case when v_sort = 'status' and v_dir = 'desc' then f.status end desc,
               case when v_sort = 'follow_up' and v_dir = 'asc' then f.follow_up_on end asc nulls last,
               case when v_sort = 'follow_up' and v_dir = 'desc' then f.follow_up_on end desc nulls last,
               case when v_sort = 'person' and v_dir = 'asc' then lower(f.assignee) end asc nulls last,
               case when v_sort = 'person' and v_dir = 'desc' then lower(f.assignee) end desc nulls last,
               f.created_at desc, f.id desc) as n
    from f
  )
  select (select count(*) from f),
         coalesce((
           select jsonb_agg(jsonb_build_object(
                    'id', r.id, 'created_at', r.created_at, 'form', r.form, 'first_name', r.first_name,
                    'last_name', r.last_name, 'company', r.company, 'email', r.email, 'phone', r.phone,
                    'service', r.service, 'status', r.status, 'outcome', r.outcome, 'assigned_to', r.assigned_to,
                    'assignee', r.assignee, 'follow_up_on', r.follow_up_on,
                    'due', case when r.follow_up_on is null or r.status in ('closed', 'spam') then null
                                when r.follow_up_on < v_today then 'overdue'
                                when r.follow_up_on = v_today then 'today' end,
                    'before', exists (
                      select 1 from public.leads b
                      where b.id <> r.id and b.created_at < r.created_at
                        and ((r.email_norm is not null and b.email_norm = r.email_norm)
                             or (r.phone_digits is not null and b.phone_digits = r.phone_digits))))
                  order by r.n)
           from o r
           where r.n > (v_page - 1) * v_size and r.n <= v_page * v_size), '[]'::jsonb)
    into v_total, v_rows;

  insert into public.audit_log (user_id, action, detail)
  values (v_me, 'view_list', jsonb_strip_nulls(jsonb_build_object(
    'view', v_view, 'status', p_status, 'form', p_form, 'service', p_service, 'person', p_person,
    'unassigned', case when p_unassigned then true end, 'from', p_from, 'to', p_to,
    'search', case when v_search is not null then true end,
    'sort', v_sort, 'dir', v_dir, 'page', v_page, 'size', v_size, 'rows', jsonb_array_length(v_rows))));

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'today', v_today,
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', coalesce(p.full_name, s.full_name))
                       order by lower(coalesce(p.full_name, s.full_name)))
      from public.staff s left join public.people p on p.user_id = s.user_id), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(v.service order by v.service)
      from (select distinct l.service from public.leads l where l.service is not null) v), '[]'::jsonb)
  );
end;
$$;

-- ── 3. Delete (C6) ─────────────────────────────────────────────────────────────────
-- The trigger, extended: the delete row carries the form, the received date, the reason
-- and the number of notes (C6). Everything else as in Stage 3.
create or replace function private.log_lead_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Which lead (its id, form and received date), who, when and why, with no personal
    -- data (C6). The reason is set by admin_delete_leads for its own transaction; a
    -- delete made elsewhere (the SQL editor) has none. The notes are counted with the
    -- places they left in the notes' chain, whichever of the two triggers ran first.
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'deleted', old.id, jsonb_build_object(
      'form', old.form,
      'received_at', old.created_at,
      'reason', nullif(current_setting('app.delete_reason', true), ''),
      'notes', (select count(*) from public.lead_notes n where n.lead_id = old.id)
             + (select count(*) from private.lead_note_gone g where g.lead_id = old.id)));
    return old;
  end if;
  if new.status is distinct from old.status then
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'status_changed', new.id,
            jsonb_build_object('from', old.status, 'to', new.status)
            || case when current_setting('app.status_cause', true) = 'first_contact'
                    then jsonb_build_object('cause', 'first_contact') else '{}'::jsonb end);
  end if;
  if new.status = 'closed' and (old.status is distinct from 'closed' or new.outcome is distinct from old.outcome) then
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'closed', new.id, jsonb_build_object('outcome', new.outcome));
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'assigned', new.id, jsonb_build_object('from', old.assigned_to, 'to', new.assigned_to));
  end if;
  if new.follow_up_on is distinct from old.follow_up_on then
    insert into public.audit_log (user_id, action, lead_id, detail)
    values (auth.uid(), 'follow_up_set', new.id, jsonb_build_object('from', old.follow_up_on, 'to', new.follow_up_on));
  end if;
  if new.staff_note is distinct from old.staff_note then
    insert into public.audit_log (user_id, action, lead_id) values (auth.uid(), 'note_changed', new.id);
  end if;
  return new;
end;
$$;

grant delete on table public.leads to lead_admin;
drop policy if exists "owner deletes leads" on public.leads;
create policy "owner deletes leads" on public.leads
  for delete to lead_admin using ((select public.is_owner_mfa()));

-- Delete 1 to 30 leads, all or none, with the reason. The owner and the code are checked
-- first, then the reason, then the leads (each must exist; they are locked).
create or replace function public.admin_delete_leads(p_ids uuid[], p_reason text)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_n integer;
begin
  perform private.require_owner_fresh_code();
  v_reason := private.reason(p_reason);
  v_n := private.lock_leads(p_ids);
  perform set_config('app.delete_reason', v_reason, true);
  delete from public.leads l where l.id = any(p_ids);
  perform set_config('app.delete_reason', '', true);
  return v_n;
end;
$$;

-- ── 4. Export (C7, L2, L4) ─────────────────────────────────────────────────────────
-- The leads the Leads page shows for these filters (every page), newest first, as one
-- JSON array: one value, so no row limit of the Data API can shorten the file.
create or replace function public.admin_export(
  p_reason text,
  p_search text default null,
  p_status public.lead_status default null,
  p_form text default null,
  p_service text default null,
  p_person uuid default null,
  p_unassigned boolean default false,
  p_from date default null,
  p_to date default null,
  p_view text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_rows jsonb;
begin
  perform private.require_owner_fresh_code();
  v_reason := private.reason(p_reason);
  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at desc, l.id desc), '[]'::jsonb)
    into v_rows
  from public.leads l
  where l.id in (select private.matching_leads(p_search, p_status, p_form, p_service, p_person, p_unassigned,
                                                p_from, p_to, p_view));
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'export', jsonb_strip_nulls(jsonb_build_object(
    'view', coalesce(p_view, 'all'), 'status', p_status, 'form', p_form, 'service', p_service, 'person', p_person,
    'unassigned', case when p_unassigned then true end, 'from', p_from, 'to', p_to,
    'search', case when nullif(btrim(coalesce(p_search, '')), '') is not null then true end,
    'rows', jsonb_array_length(v_rows), 'reason', v_reason)));
  return v_rows;
end;
$$;

-- The Phase 5 export, which the live Export button calls until this stage is merged:
-- owner only from now on (C7). Dropped in Stage 8.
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
  if not public.is_owner_mfa() then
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

-- ── 5. The Audit log as a CSV file (L10) ───────────────────────────────────────────
-- Its own action in the log: the list of Stage 2, plus audit_downloaded. A wider list
-- only (expand): every row the live app writes still passes. Checked on every row at once.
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
    'audit_downloaded'
  )
);

-- The rows the Audit log page shows for these filters, newest first: the newest 20,000
-- (a file the browser can download in one answer; narrower dates give the rest). The
-- answer says how many matched, with the people's names for the details. Logged after the
-- read, so the file ends just before its own row.
create or replace function public.admin_audit_export(
  p_person uuid default null,
  p_action text default null,
  p_lead uuid default null,
  p_from date default null,
  p_to date default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := (p_from::timestamp at time zone 'America/Chicago');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'America/Chicago');
  v_total bigint;
  v_rows jsonb;
begin
  perform private.require_owner_fresh_code();
  if (p_action is not null and char_length(p_action) > 40)
     or (p_from is not null and p_to is not null and p_from > p_to) then
    raise exception 'bad filter' using errcode = '22023';
  end if;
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
    limit 20000
  ) r;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'audit_downloaded', jsonb_strip_nulls(jsonb_build_object(
    'person', p_person, 'action', p_action, 'lead', p_lead, 'from', p_from, 'to', p_to,
    'rows', jsonb_array_length(v_rows))));
  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    -- Names for the "Detail" words (a change of person names both people).
    'people', coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.full_name) order by p.full_name)
                        from public.people p), '[]'::jsonb)
  );
end;
$$;

-- ── 6. Owners and rights (as before: CREATE on public only for these statements) ──────
grant create on schema public to lead_admin;
alter function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) owner to lead_admin;
alter function public.admin_delete_leads(uuid[], text) owner to lead_admin;
alter function public.admin_export(text, text, public.lead_status, text, text, uuid, boolean, date, date, text) owner to lead_admin;
alter function public.admin_export_leads(public.lead_status) owner to lead_admin;
alter function public.admin_audit_export(uuid, text, uuid, date, date) owner to lead_admin;
revoke create on schema public from lead_admin;

revoke all on function public.admin_delete_leads(uuid[], text) from public, anon, service_role;
revoke all on function public.admin_export(text, text, public.lead_status, text, text, uuid, boolean, date, date, text) from public, anon, service_role;
revoke all on function public.admin_audit_export(uuid, text, uuid, date, date) from public, anon, service_role;
grant execute on function public.admin_delete_leads(uuid[], text) to authenticated;
grant execute on function public.admin_export(text, text, public.lead_status, text, text, uuid, boolean, date, date, text) to authenticated;
grant execute on function public.admin_audit_export(uuid, text, uuid, date, date) to authenticated;
