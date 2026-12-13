-- Admin v2, Stage 8 (part 2 of 2): the contract (docs/admin-v2-plan.md B, K).
--
-- Expand first, contract later: the stages before kept the Phase 5 functions and the
-- single note (leads.staff_note) for the app that was live while each was pushed. The
-- app of Stage 7 (live now) and of Stage 8 calls none of them, so they go here. The
-- whole file is one transaction: if any step fails, nothing of it stays.
--
-- What this migration guarantees:
-- 1. It first checks that every single note is in its lead's timeline: each non-empty
--    leads.staff_note has its "carried over" note (Stage 3) with exactly the same text.
--    If one is missing, it stops with a message and changes nothing.
-- 2. The functions the app no longer calls are dropped (the list below, each replaced
--    by the function named beside it). No other function goes.
-- 3. leads.staff_note goes (with its length check). The lead-change trigger no longer
--    looks at it; the export keeps its "staff_note" column, filled from the carried-over
--    note, so the file the owner downloads is the same as before.
-- 4. Nothing else is removed or changed: the log, the notes, people, staff, the chains
--    and every row stay exactly as they are. This file writes no log row and no note.

-- ── 1. Every single note is in its timeline, or nothing happens ───────────────────
do $$
declare
  v_missing integer;
begin
  select count(*) into v_missing
  from public.leads l
  where nullif(btrim(l.staff_note), '') is not null
    and not exists (
      select 1 from public.lead_notes n
      where n.lead_id = l.id and n.kind = 'carried_over' and n.body = l.staff_note
    );
  if v_missing > 0 then
    raise exception 'Stage 8 stopped: % lead(s) have a single note that is not in their timeline. Nothing was changed.',
      v_missing using errcode = 'P0001';
  end if;
end
$$;

-- ── 2. The lead-change trigger, without the single note ───────────────────────────
-- As in Stage 4, less the note_changed branch: the column is about to go, and nothing
-- has been able to change it since Stage 3.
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
  return new;
end;
$$;

-- ── 3. The export keeps its "staff_note" column ────────────────────────────────────
-- As in Stage 4; each row's "staff_note" is now the lead's carried-over note (the same
-- text, checked in step 1), so the CSV is unchanged.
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
  select coalesce(jsonb_agg(
           to_jsonb(l) || jsonb_build_object('staff_note', (
             select n.body from public.lead_notes n
             where n.lead_id = l.id and n.kind = 'carried_over'
             order by n.id limit 1))
           order by l.created_at desc, l.id desc), '[]'::jsonb)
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
grant create on schema public to lead_admin;
alter function public.admin_export(text, text, public.lead_status, text, text, uuid, boolean, date, date, text)
  owner to lead_admin;
revoke create on schema public from lead_admin;

-- ── 4. The functions the app no longer calls ───────────────────────────────────────
-- Each was kept only for the app that was live while a later stage was pushed:
--   admin_list_leads   → admin_leads       (Stage 3)
--   admin_get_lead     → admin_lead        (Stage 3)
--   admin_update_lead  → admin_set_status and admin_add_note (Stage 3)
--   admin_whoami       → admin_me          (Stage 5)
--   admin_audit        → admin_audit_log   (Stage 2)
--   admin_export_leads → admin_export      (Stage 4)
drop function if exists public.admin_list_leads(public.lead_status, integer);
drop function if exists public.admin_get_lead(uuid);
drop function if exists public.admin_update_lead(uuid, public.lead_status, text);
drop function if exists public.admin_whoami();
drop function if exists public.admin_audit(integer);
drop function if exists public.admin_export_leads(public.lead_status);

-- ── 5. The single note ────────────────────────────────────────────────────────────
-- Its text lives on as the first note of each timeline (checked in step 1). Its length
-- check goes with it.
alter table public.leads drop column if exists staff_note;
