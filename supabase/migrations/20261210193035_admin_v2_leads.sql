-- Admin v2, Stage 3: leads, the daily work (docs/admin-v2-plan.md C0, C1, C3, C4, F, K, L1, L6).
--
-- What this migration guarantees:
-- 1. A lead can be given to a person, get a follow-up date, and be closed with an outcome.
--    Every such change is logged by a trigger, from every path (C1): the admin, or the
--    SQL editor (then with no person, "outside the admin").
-- 2. Notes and the contact log live in `lead_notes`: add only, like the log (C3). No role,
--    postgres included, can change a note, or delete one while its lead exists. A note
--    goes only with its lead (the cascade of a lead's delete, N-D5). Each note is chained
--    to the one before (L1); a note that went with its lead leaves its place in the chain
--    (its hash, never its text), so the chain still checks.
-- 3. Today's single staff note becomes the first entry of its lead's timeline, with the
--    author and time of the newest "note changed" log row, or "author unknown" (K).
--    `staff_note` stays (read only for the admin) until Stage 8.
-- 4. A lead closed before v2 gets the outcome "not recorded", which no screen offers (K,
--    N-D6). From now on a closed lead always has an outcome (a check constraint).
-- 5. The table, the lead page and every change go through the functions below; each
--    read writes its log row in the same transaction, as before.
--
-- Expand only. The app that is live while this is pushed keeps working until its pull
-- request is merged: admin_list_leads, admin_get_lead, admin_update_lead and
-- admin_export_leads keep their names, arguments and answers. admin_update_lead no
-- longer overwrites the single note: a changed note is added to the timeline instead,
-- and admin_get_lead shows the newest note in its place, so the old screen still shows
-- what was saved. The applied migrations are not edited. The whole file is one transaction.

-- ── 1. New columns on leads ───────────────────────────────────────────────────────
do $$
begin
  create type public.lead_outcome as enum ('client', 'not_fit', 'no_reply', 'not_recorded');
exception
  when duplicate_object then null;
end
$$;
do $$
begin
  create type public.note_kind as enum ('note', 'no_answer', 'voicemail', 'emailed', 'spoke', 'carried_over');
exception
  when duplicate_object then null;
end
$$;

alter table public.leads add column if not exists assigned_to uuid references public.people (user_id);
alter table public.leads add column if not exists follow_up_on date;
alter table public.leads add column if not exists outcome public.lead_outcome;
alter table public.leads add column if not exists closed_at timestamptz;
-- For "contacted us before" (2.7) and the search (2.9): the email as typed, lower-case and
-- trimmed; the phone's last 10 digits (fewer than 7 digits is not a phone number to match).
alter table public.leads add column if not exists email_norm text
  generated always as (nullif(lower(btrim(email)), '')) stored;
alter table public.leads add column if not exists phone_digits text
  generated always as (
    case when char_length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) >= 7
         then right(regexp_replace(phone, '\D', '', 'g'), 10) end
  ) stored;

create index if not exists leads_assigned_to_idx on public.leads (assigned_to);
create index if not exists leads_follow_up_on_idx on public.leads (follow_up_on);
create index if not exists leads_email_norm_idx on public.leads (email_norm);
create index if not exists leads_phone_digits_idx on public.leads (phone_digits);

-- Leads closed before v2 (K, N-D6): no outcome was asked, so none is invented. Their
-- closing time is the newest "closed" status change in the log, when there is one.
-- The Phase 5 trigger logs only status and note changes, so this logs nothing.
update public.leads l
   set outcome = 'not_recorded',
       closed_at = (
         select max(a.at) from public.audit_log a
         where a.lead_id = l.id and a.action = 'status_changed' and a.detail ->> 'to' = 'closed'
       )
 where l.status = 'closed' and l.outcome is null;

-- A closed lead has an outcome. Every lead closed before v2 has one now (above), so the
-- constraint is checked on every row at once.
alter table public.leads drop constraint if exists leads_closed_outcome;
alter table public.leads add constraint leads_closed_outcome
  check (status <> 'closed' or outcome is not null) not valid;
alter table public.leads validate constraint leads_closed_outcome;

-- ── 2. Notes and the contact log: add only, chained (C3, L1) ───────────────────────
create table if not exists public.lead_notes (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads (id) on delete cascade,
  at timestamptz not null default now(),
  author_id uuid references public.people (user_id),
  kind public.note_kind not null,
  body text,
  chain_seq bigint not null,
  prev_hash bytea not null,
  hash bytea not null,
  constraint lead_notes_body check (
    case kind
      when 'note' then body is not null and char_length(btrim(body)) between 1 and 2000
      when 'carried_over' then body is not null and char_length(body) <= 2000
      else body is null or char_length(btrim(body)) between 1 and 500
    end
  )
);
create index if not exists lead_notes_lead_idx on public.lead_notes (lead_id, id desc);
create unique index if not exists lead_notes_chain_seq_key on public.lead_notes (chain_seq);
alter table public.lead_notes enable row level security;
revoke all on table public.lead_notes from anon, authenticated, service_role;

insert into private.log_chain (log) values ('lead_notes') on conflict (log) do nothing;

-- A note that went with its lead (N-D5) leaves its place in the chain: position, lead
-- and hashes only, never its text.
create table if not exists private.lead_note_gone (
  chain_seq bigint primary key,
  lead_id uuid not null,
  prev_hash bytea not null,
  hash bytea not null,
  gone_at timestamptz not null default now()
);
alter table private.lead_note_gone enable row level security;
revoke all on table private.lead_note_gone from public, anon, authenticated, service_role;

-- The hash of one note: SHA-256 of the previous note's hash and this note's content.
create or replace function private.note_row_hash(
  p_prev bytea, p_seq bigint, p_id bigint, p_at timestamptz, p_author uuid, p_lead uuid, p_kind text, p_body text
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
        coalesce(p_author::text, '-'),
        p_lead::text,
        p_kind,
        case when p_body is null then '-' else 'b' || p_body end
      ),
      'UTF8'
    )
  )
$$;
revoke all on function private.note_row_hash(bytea, bigint, bigint, timestamptz, uuid, uuid, text, text)
  from public, anon, authenticated, service_role;

create or replace function private.chain_note_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq bigint;
  v_head bytea;
begin
  select c.seq, c.head into v_seq, v_head from private.log_chain c where c.log = 'lead_notes' for update;
  new.chain_seq := v_seq + 1;
  new.prev_hash := v_head;
  new.hash := private.note_row_hash(v_head, new.chain_seq, new.id, new.at, new.author_id, new.lead_id, new.kind::text, new.body);
  update private.log_chain set seq = new.chain_seq, head = new.hash where log = 'lead_notes';
  return new;
end;
$$;
revoke all on function private.chain_note_row() from public, anon, authenticated, service_role;
drop trigger if exists lead_notes_chain on public.lead_notes;
create trigger lead_notes_chain
  before insert on public.lead_notes
  for each row execute function private.chain_note_row();

-- No change, for every role (postgres included). A delete only when the lead itself is
-- gone (the cascade of its delete); the note's place in the chain stays.
create or replace function private.guard_lead_note()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'The lead_notes table only accepts new rows. A correction is a new note.'
      using errcode = '42501';
  end if;
  if exists (select 1 from public.leads l where l.id = old.lead_id) then
    raise exception 'A note stays as long as its lead. A correction is a new note.'
      using errcode = '42501';
  end if;
  insert into private.lead_note_gone (chain_seq, lead_id, prev_hash, hash)
  values (old.chain_seq, old.lead_id, old.prev_hash, old.hash);
  return old;
end;
$$;
revoke all on function private.guard_lead_note() from public, anon, authenticated, service_role;
drop trigger if exists lead_notes_add_only on public.lead_notes;
create trigger lead_notes_add_only
  before update or delete on public.lead_notes
  for each row execute function private.guard_lead_note();
drop trigger if exists lead_notes_no_truncate on public.lead_notes;
create trigger lead_notes_no_truncate
  before truncate on public.lead_notes
  for each statement execute function private.refuse_log_change();

-- Each note and contact is logged (its kind, never its text), from every path.
create or replace function private.log_note_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_log (user_id, action, lead_id, detail)
  values (
    auth.uid(),
    case when new.kind in ('note', 'carried_over') then 'note_added' else 'contact_logged' end,
    new.lead_id,
    jsonb_build_object('kind', new.kind, 'note', new.id)
  );
  return new;
end;
$$;
revoke all on function private.log_note_row() from public, anon, authenticated, service_role;
drop trigger if exists lead_notes_audit on public.lead_notes;
create trigger lead_notes_audit
  after insert on public.lead_notes
  for each row execute function private.log_note_row();

-- The notes' chain checked from its first note to its head (with "Check the record").
-- Broken when a note no longer matches its hash, a note's previous hash is not the hash
-- of the one before it, a position is missing, the head is not the last position, or a
-- place left by a removed note belongs to a lead that still exists or whose delete is
-- not in the log.
create or replace function private.notes_chain_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with entries as (
    select n.chain_seq, n.prev_hash, n.hash,
           private.note_row_hash(n.prev_hash, n.chain_seq, n.id, n.at, n.author_id, n.lead_id, n.kind::text, n.body) as computed,
           true as kept
    from public.lead_notes n
    union all
    select g.chain_seq, g.prev_hash, g.hash,
           case when not exists (select 1 from public.leads l where l.id = g.lead_id)
                 and exists (select 1 from public.audit_log a where a.lead_id = g.lead_id and a.action = 'deleted')
                then g.hash end,
           false
    from private.lead_note_gone g
  ),
  ordered as (
    select e.*, lag(e.hash) over (order by e.chain_seq) as before_hash,
           lag(e.chain_seq) over (order by e.chain_seq) as before_seq
    from entries e
  ),
  checked as (
    select count(*) filter (where o.kept) as n,
           count(*) filter (where not o.kept) as gone,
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
    'gone', k.gone,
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
  where c.log = 'lead_notes'
$$;
revoke all on function private.notes_chain_status() from public, anon, authenticated, service_role;

-- ── 3. Today's single note becomes the first entry of its timeline (K) ─────────────
-- Author and time: the newest "note changed" log row of its lead (who last saved it, and
-- when). No such row, or a person the firm's record does not know: "author unknown".
-- No such row: the time is now (when it was carried over). Logged by the trigger above
-- with no person (made by this migration, outside the admin).
insert into public.lead_notes (lead_id, at, author_id, kind, body)
select l.id, coalesce(c.at, now()), p.user_id, 'carried_over', l.staff_note
from public.leads l
left join lateral (
  select a.at, a.user_id from public.audit_log a
  where a.lead_id = l.id and a.action = 'note_changed'
  order by a.at desc, a.id desc
  limit 1
) c on true
left join public.people p on p.user_id = c.user_id
where nullif(btrim(l.staff_note), '') is not null
  and not exists (select 1 from public.lead_notes n where n.lead_id = l.id and n.kind = 'carried_over')
order by coalesce(c.at, now()), l.created_at, l.id;

-- ── 4. Every change to a lead is logged (C1) ──────────────────────────────────────
-- Closing sets the closing time, and "not recorded" when no outcome came with it; any
-- other status clears the outcome and that time. From every path, inserts included, so
-- the app that is live before this stage is merged keeps working (expand only).
create or replace function private.keep_lead_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'closed' then
    if tg_op = 'INSERT' or old.status is distinct from 'closed' then
      new.closed_at := coalesce(new.closed_at, now());
    end if;
    -- Closed anywhere but the new screens (an old admin tab, the SQL editor, an import):
    -- "not recorded", as for the leads closed before v2. The new screens always send one.
    new.outcome := coalesce(new.outcome, 'not_recorded');
  else
    new.outcome := null;
    new.closed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.keep_lead_state() from public, anon, authenticated, service_role;
drop trigger if exists leads_keep_state on public.leads;
create trigger leads_keep_state
  before insert or update on public.leads
  for each row execute function private.keep_lead_state();

-- The Phase 5 trigger, extended: status (with its cause, when the first contact moved
-- it), closing with its outcome, the person, the follow-up date. The person is the
-- signed-in member, or null outside the admin. Never a note's text.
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

-- ── 5. Rights of the functions' owner ─────────────────────────────────────────────
-- lead_admin may change only status, person, follow-up and outcome (the closing time is
-- set by the trigger). From now on not the single note: notes are added, never changed.
revoke update (staff_note) on table public.leads from lead_admin;
grant update (assigned_to, follow_up_on, outcome) on table public.leads to lead_admin;
grant select, insert on table public.lead_notes to lead_admin;
drop policy if exists "admin reads notes" on public.lead_notes;
create policy "admin reads notes" on public.lead_notes
  for select to lead_admin using ((select public.is_staff_mfa()));
drop policy if exists "admin adds own notes" on public.lead_notes;
create policy "admin adds own notes" on public.lead_notes
  for insert to lead_admin
  with check ((select public.is_staff_mfa()) and author_id = (select private.staff_uid()));
grant execute on function private.notes_chain_status() to lead_admin;

-- ── 6. Helpers for the functions ──────────────────────────────────────────────────
-- Today in Central time (follow-ups are dates in the firm's time zone).
create or replace function private.firm_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Chicago')::date $$;
revoke all on function private.firm_today() from public, anon, authenticated, service_role;
grant execute on function private.firm_today() to lead_admin;

-- The ids of a change to several leads: 1 to 30, no repeats, every one an existing lead,
-- locked until the end of the request. Otherwise nothing is changed (all or nothing).
create or replace function private.lock_leads(p_ids uuid[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_n integer := coalesce(cardinality(p_ids), 0);
  v_found integer;
begin
  if v_n < 1 or v_n > 30 or array_position(p_ids, null) is not null
     or (select count(distinct i) from unnest(p_ids) i) <> v_n then
    raise exception 'between 1 and 30 different leads' using errcode = '22023';
  end if;
  select count(*) into v_found from (
    select 1 from public.leads l where l.id = any(p_ids) for update
  ) f;
  if v_found <> v_n then
    raise exception 'a lead no longer exists; nothing was changed' using errcode = 'P0002';
  end if;
  return v_n;
end;
$$;
revoke all on function private.lock_leads(uuid[]) from public, anon, authenticated, service_role;
grant execute on function private.lock_leads(uuid[]) to lead_admin;

-- ── 7. Functions (C4) ─────────────────────────────────────────────────────────────
-- The Leads table: a page of 10, 20 or 30 rows, with the search, filters, view and sort,
-- and the total. Sorts come from a fixed list (no SQL is built from the input). Logged
-- with the filters and the view, never the search text.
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
  v_week timestamptz := (date_trunc('week', now() at time zone 'America/Chicago') at time zone 'America/Chicago');
  v_page integer := coalesce(p_page, 1);
  v_size integer := coalesce(p_size, 20);
  v_sort text := coalesce(p_sort, 'received');
  v_dir text := coalesce(p_dir, 'desc');
  v_view text := coalesce(p_view, 'all');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_digits text;
  v_from timestamptz := (p_from::timestamp at time zone 'America/Chicago');
  v_to timestamptz := ((p_to + 1)::timestamp at time zone 'America/Chicago');
  v_total bigint;
  v_rows jsonb;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_size not in (10, 20, 30)
     or v_page < 1 or v_page > 100000
     or v_sort not in ('received', 'name', 'status', 'follow_up', 'person')
     or v_dir not in ('asc', 'desc')
     or v_view not in ('all', 'mine', 'unassigned', 'overdue', 'booked_week')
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

  with f as (
    select l.id, l.created_at, l.form, l.first_name, l.last_name, l.company, l.email, l.phone, l.service,
           l.status, l.outcome, l.assigned_to, p.full_name as assignee, l.follow_up_on, l.email_norm, l.phone_digits
    from public.leads l
    left join public.people p on p.user_id = l.assigned_to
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
          end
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

-- One lead: its details, the notes timeline, the history (newest 200 rows, every person,
-- the owner included), other requests from the same email or phone, and the current
-- members (for "assign"). Null when there is no such lead (and nothing is logged).
create or replace function public.admin_lead(p_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := private.firm_today();
  v_lead jsonb;
  v_email text;
  v_digits text;
  v_created timestamptz;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
           'id', l.id, 'created_at', l.created_at, 'form', l.form, 'first_name', l.first_name,
           'last_name', l.last_name, 'company', l.company, 'email', l.email, 'phone', l.phone,
           'preferred_contact', l.preferred_contact, 'industry', l.industry, 'service', l.service,
           'best_time', l.best_time, 'heard_from', l.heard_from, 'wants_updates', l.wants_updates,
           'message', l.message, 'status', l.status, 'outcome', l.outcome, 'assigned_to', l.assigned_to,
           'assignee', p.full_name, 'follow_up_on', l.follow_up_on, 'closed_at', l.closed_at,
           'due', case when l.follow_up_on is null or l.status in ('closed', 'spam') then null
                       when l.follow_up_on < v_today then 'overdue'
                       when l.follow_up_on = v_today then 'today' end),
         l.email_norm, l.phone_digits, l.created_at
    into v_lead, v_email, v_digits, v_created
  from public.leads l
  left join public.people p on p.user_id = l.assigned_to
  where l.id = p_id;
  if v_lead is null then
    return null;
  end if;
  insert into public.audit_log (user_id, action, lead_id) values (private.staff_uid(), 'view_lead', p_id);
  return jsonb_build_object(
    'lead', v_lead,
    'today', v_today,
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'at', n.at, 'kind', n.kind, 'body', n.body,
                                          'author_id', n.author_id, 'author', p.full_name)
                       order by n.at desc, n.id desc)
      from public.lead_notes n
      left join public.people p on p.user_id = n.author_id
      where n.lead_id = p_id), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('at', h.at, 'action', h.action, 'detail', h.detail,
                                          'user_id', h.user_id, 'staff_name', h.full_name)
                       order by h.at desc, h.id desc)
      from (
        select a.id, a.at, a.action, a.detail, a.user_id, p.full_name
        from public.audit_log a
        left join public.people p on p.user_id = a.user_id
        where a.lead_id = p_id
        order by a.at desc, a.id desc
        limit 200
      ) h), '[]'::jsonb),
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'created_at', o.created_at, 'status', o.status, 'form', o.form)
                       order by o.created_at desc, o.id desc)
      from (
        select o.id, o.created_at, o.status, o.form
        from public.leads o
        where o.id <> p_id
          and ((v_email is not null and o.email_norm = v_email) or (v_digits is not null and o.phone_digits = v_digits))
        order by o.created_at desc, o.id desc
        limit 20
      ) o), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', s.user_id, 'name', coalesce(p.full_name, s.full_name))
                       order by lower(coalesce(p.full_name, s.full_name)))
      from public.staff s left join public.people p on p.user_id = s.user_id), '[]'::jsonb)
  );
end;
$$;

-- Give leads to a person, or to nobody. "I'll take it" is the same call with your own id.
-- The person must be a current member. Logged by the trigger (assigned {from, to}).
create or replace function public.admin_assign(p_ids uuid[], p_person uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_person is not null and not exists (select 1 from public.staff s where s.user_id = p_person) then
    raise exception 'not a current member' using errcode = '22023';
  end if;
  v_n := private.lock_leads(p_ids);
  update public.leads l set assigned_to = p_person
   where l.id = any(p_ids) and l.assigned_to is distinct from p_person;
  return v_n;
end;
$$;

-- One click on the contact log (2.2): a contact entry with an optional short note. The
-- first contact moves a New lead to Contacted (2.3). False when there is no such lead.
create or replace function public.admin_log_contact(p_id uuid, p_kind text, p_note text default null)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status public.lead_status;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('no_answer', 'voicemail', 'emailed', 'spoke') then
    raise exception 'unknown contact' using errcode = '22023';
  end if;
  select l.status into v_status from public.leads l where l.id = p_id for update;
  if not found then
    return false;
  end if;
  insert into public.lead_notes (lead_id, author_id, kind, body)
  values (p_id, private.staff_uid(), p_kind::public.note_kind, v_note);
  if v_status = 'new' then
    perform set_config('app.status_cause', 'first_contact', true);
    update public.leads l set status = 'contacted' where l.id = p_id;
    perform set_config('app.status_cause', '', true);
  end if;
  return true;
end;
$$;

-- A note on the timeline (2.4): 1 to 2,000 characters. False when there is no such lead.
create or replace function public.admin_add_note(p_id uuid, p_body text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''));
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'a note has 1 to 2,000 characters' using errcode = '22023';
  end if;
  perform 1 from public.leads l where l.id = p_id for update;
  if not found then
    return false;
  end if;
  insert into public.lead_notes (lead_id, author_id, kind, body) values (p_id, private.staff_uid(), 'note', v_body);
  return true;
end;
$$;

-- The follow-up date (2.5), a date in Central time from today to two years ahead, or
-- none. False when there is no such lead.
create or replace function public.admin_set_follow_up(p_id uuid, p_on date)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := private.firm_today();
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_on is not null and (p_on < v_today or p_on > v_today + 730) then
    raise exception 'a follow-up date is today or later, at most two years ahead' using errcode = '22023';
  end if;
  update public.leads l set follow_up_on = p_on where l.id = p_id and l.follow_up_on is distinct from p_on;
  return exists (select 1 from public.leads l where l.id = p_id);
end;
$$;

-- The status of one or several leads (2.6). Closing needs an outcome (client, not a fit,
-- no reply); "not recorded" is only for leads closed before v2. Any other status clears
-- the outcome. All or nothing.
create or replace function public.admin_set_status(
  p_ids uuid[], p_status public.lead_status, p_outcome public.lead_outcome default null
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_status is null
     or (p_status = 'closed' and (p_outcome is null or p_outcome = 'not_recorded'))
     or (p_status <> 'closed' and p_outcome is not null) then
    raise exception 'closing needs an outcome; other statuses take none' using errcode = '22023';
  end if;
  v_n := private.lock_leads(p_ids);
  update public.leads l
     set status = p_status, outcome = p_outcome
   where l.id = any(p_ids) and (l.status is distinct from p_status or l.outcome is distinct from p_outcome);
  return v_n;
end;
$$;

-- A change to several leads at once (2.14): status and/or person, at most 30, in one
-- request and one transaction, all or nothing. One row per lead from the triggers, plus
-- one bulk_changed row with the count.
create or replace function public.admin_bulk(
  p_ids uuid[],
  p_status public.lead_status default null,
  p_outcome public.lead_outcome default null,
  p_person uuid default null,
  p_unassign boolean default false
)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_n integer;
  v_assign boolean := p_person is not null or coalesce(p_unassign, false);
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (p_status is null and not v_assign)
     or (p_person is not null and coalesce(p_unassign, false))
     or (p_status is null and p_outcome is not null) then
    raise exception 'nothing to change' using errcode = '22023';
  end if;
  if p_status is not null then
    v_n := public.admin_set_status(p_ids, p_status, p_outcome);
  end if;
  if v_assign then
    v_n := public.admin_assign(p_ids, p_person);
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'bulk_changed', jsonb_strip_nulls(jsonb_build_object(
    'count', v_n, 'status', p_status, 'outcome', p_outcome,
    'assignee', case when coalesce(p_unassign, false) then 'none' else p_person::text end,
    'leads', to_jsonb(p_ids))));
  return v_n;
end;
$$;

-- ── 8. The live app's functions, kept (expand only) ───────────────────────────────
-- One lead for the Phase 5 screen: unchanged, except that its single note now shows the
-- newest note of the timeline (what that screen saved last).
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
  select to_jsonb(l) - 'email_norm' - 'phone_digits'
         || jsonb_build_object('staff_note', coalesce((
              select n.body from public.lead_notes n
              where n.lead_id = l.id and n.kind in ('note', 'carried_over')
              order by n.id desc limit 1), l.staff_note))
    into v_lead
  from public.leads l where l.id = p_id;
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

-- The Phase 5 save (status and the single note), for the live app until this stage's
-- pull request is merged. The note is no longer overwritten: a changed note is added to
-- the timeline. Closing here records no outcome ("not recorded": that screen does not
-- ask). False when there is no such lead.
create or replace function public.admin_update_lead(p_id uuid, p_status public.lead_status, p_staff_note text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status public.lead_status;
  v_outcome public.lead_outcome;
  v_current text;
  v_note text := nullif(btrim(coalesce(p_staff_note, '')), '');
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(v_note) > 2000 then
    raise exception 'a note has at most 2,000 characters' using errcode = '23514';
  end if;
  select l.status, l.outcome, coalesce((
           select n.body from public.lead_notes n
           where n.lead_id = l.id and n.kind in ('note', 'carried_over')
           order by n.id desc limit 1), l.staff_note)
    into v_status, v_outcome, v_current
  from public.leads l where l.id = p_id for update;
  if not found then
    return false;
  end if;
  if p_status is distinct from v_status then
    update public.leads l
       set status = p_status,
           outcome = case when p_status = 'closed' then coalesce(v_outcome, 'not_recorded') end
     where l.id = p_id;
  end if;
  if v_note is not null and v_note is distinct from v_current then
    insert into public.lead_notes (lead_id, author_id, kind, body) values (p_id, private.staff_uid(), 'note', v_note);
  end if;
  return true;
end;
$$;

-- The owner's Audit log: unchanged, except that "Check the record" also checks the
-- notes' chain.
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
  v_notes jsonb;
begin
  if not public.is_owner_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_page > 100000 or (p_action is not null and char_length(p_action) > 40) then
    raise exception 'bad filter' using errcode = '22023';
  end if;
  -- Both checks read everything, so they run before this view's own row is written
  -- (see Stage 2): writing a row takes the chain's lock until the end of the request.
  if p_check then
    v_chain := private.audit_chain_status();
    v_notes := private.notes_chain_status();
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
    'chain', v_chain,
    'notes_chain', v_notes
  );
end;
$$;

-- ── 9. Owners and rights (as in Phase 5: CREATE on public only for these statements) ─
grant create on schema public to lead_admin;
alter function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) owner to lead_admin;
alter function public.admin_lead(uuid) owner to lead_admin;
alter function public.admin_assign(uuid[], uuid) owner to lead_admin;
alter function public.admin_log_contact(uuid, text, text) owner to lead_admin;
alter function public.admin_add_note(uuid, text) owner to lead_admin;
alter function public.admin_set_follow_up(uuid, date) owner to lead_admin;
alter function public.admin_set_status(uuid[], public.lead_status, public.lead_outcome) owner to lead_admin;
alter function public.admin_bulk(uuid[], public.lead_status, public.lead_outcome, uuid, boolean) owner to lead_admin;
alter function public.admin_get_lead(uuid) owner to lead_admin;
alter function public.admin_update_lead(uuid, public.lead_status, text) owner to lead_admin;
alter function public.admin_audit_log(integer, uuid, text, uuid, date, date, boolean) owner to lead_admin;
revoke create on schema public from lead_admin;

revoke all on function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) from public, anon, service_role;
revoke all on function public.admin_lead(uuid) from public, anon, service_role;
revoke all on function public.admin_assign(uuid[], uuid) from public, anon, service_role;
revoke all on function public.admin_log_contact(uuid, text, text) from public, anon, service_role;
revoke all on function public.admin_add_note(uuid, text) from public, anon, service_role;
revoke all on function public.admin_set_follow_up(uuid, date) from public, anon, service_role;
revoke all on function public.admin_set_status(uuid[], public.lead_status, public.lead_outcome) from public, anon, service_role;
revoke all on function public.admin_bulk(uuid[], public.lead_status, public.lead_outcome, uuid, boolean) from public, anon, service_role;
grant execute on function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_lead(uuid) to authenticated;
grant execute on function public.admin_assign(uuid[], uuid) to authenticated;
grant execute on function public.admin_log_contact(uuid, text, text) to authenticated;
grant execute on function public.admin_add_note(uuid, text) to authenticated;
grant execute on function public.admin_set_follow_up(uuid, date) to authenticated;
grant execute on function public.admin_set_status(uuid[], public.lead_status, public.lead_outcome) to authenticated;
grant execute on function public.admin_bulk(uuid[], public.lead_status, public.lead_outcome, uuid, boolean) to authenticated;
-- admin_bulk calls admin_set_status and admin_assign as their owner.
grant execute on function public.admin_set_status(uuid[], public.lead_status, public.lead_outcome) to lead_admin;
grant execute on function public.admin_assign(uuid[], uuid) to lead_admin;
