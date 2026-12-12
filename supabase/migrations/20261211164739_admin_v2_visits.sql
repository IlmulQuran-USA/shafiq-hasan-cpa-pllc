-- Admin v2, Stage 6: visitors (docs/admin-v2-plan.md B, C11, G1 to G7, F, L7, L8;
-- checklist A rows 8.1 and 8.2).
--
-- What this migration guarantees:
-- 1. Counts only. visits_daily holds one row per day, page and source: the day, the
--    page (one of the site's routes, or "other"), the source (one of 12 categories, or
--    "other") and two counts. visit_days holds the day's number of people (L8). No
--    column can hold an IP address, a browser string, a time of day or an identifier.
-- 2. Bounded. Whatever is sent, a day has at most 16 pages x 13 sources rows, and at
--    most 20,000 people are counted in a day. A flood can only add to the counts.
-- 3. L7 as agreed: record_visit is the only function the API role anon may run, and it
--    refuses unless the caller sends the server's token. The database keeps only the
--    token's SHA-256 (private.visit_token, empty until the owner stores it: until then
--    every call is refused). A leaked token can only add counts.
-- 4. L8: a person is a salted SHA-256 of a value the server sends (itself a keyed hash
--    of the address and browser string, never the address). The salt is random, made
--    for one day (Central time) and kept only for that day. The day's hashes and salt
--    are deleted by the first call of the next day; only the count stays.
-- 5. Reading the counts (admin_visits) is for a member who passes the sign-in rule,
--    owner or staff (F), and is logged as view_visitors in the same transaction.
-- 6. The writer, record_visit, is owned by a new role, visit_counter, which cannot log
--    in or bypass RLS, and holds rights on the visit tables only: never on leads, the
--    log, the team or the settings.
--
-- Expand only: new tables, a new role and new functions. Nothing that exists changes,
-- so the app that is live while this is pushed keeps working. The applied migrations
-- are not edited. The whole file is one transaction: if any step fails, nothing is
-- changed.

-- ── 1. The site's pages and the sources ──────────────────────────────────────────
-- The public routes (tests/e2e/routes.ts, without the 404 page). A unit test keeps the
-- two lists in step. Anything else is counted as "other".
create or replace function private.visit_paths()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    '/', '/about', '/career', '/contact', '/disclaimer', '/free-consultation', '/industries',
    '/privacy', '/services', '/services/accounting-bookkeeping',
    '/services/business-formation-consulting', '/services/irs-representation',
    '/services/payroll', '/services/tax', '/thank-you'
  ]::text[]
$$;
revoke all on function private.visit_paths() from public, anon, authenticated, service_role;

-- The 12 categories worked out in the visitor's browser from the referring address
-- (G2). The full referring address is never sent.
create or replace function private.visit_sources()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'direct', 'google', 'bing', 'duckduckgo', 'yahoo', 'facebook', 'instagram', 'linkedin',
    'x', 'youtube', 'email', 'other-site'
  ]::text[]
$$;
revoke all on function private.visit_sources() from public, anon, authenticated, service_role;

-- ── 2. The counts (G3) ───────────────────────────────────────────────────────────
create table if not exists public.visits_daily (
  day date not null,
  path text not null check (path = any (private.visit_paths()) or path = 'other'),
  source text not null check (source = any (private.visit_sources()) or source = 'other'),
  views bigint not null default 0 check (views >= 0),
  entries bigint not null default 0 check (entries >= 0 and entries <= views),
  primary key (day, path, source)
);
alter table public.visits_daily enable row level security;
revoke all on table public.visits_daily from anon, authenticated, service_role;

-- People per day (L8): only the number.
create table if not exists public.visit_days (
  day date primary key,
  people bigint not null default 0 check (people >= 0)
);
alter table public.visit_days enable row level security;
revoke all on table public.visit_days from anon, authenticated, service_role;

-- ── 3. Private: the token's hash, the day's salt, the day's people ────────────────
-- One row. Empty until the owner stores the hash (pull request, "Owner steps").
create table if not exists private.visit_token (
  id boolean primary key default true check (id),
  token_hash bytea not null check (length(token_hash) = 32),
  set_at timestamptz not null default now()
);
alter table private.visit_token enable row level security;
revoke all on table private.visit_token from public, anon, authenticated, service_role;

-- The day's random salt: one row for today, deleted with the day.
create table if not exists private.visit_salt (
  day date primary key,
  salt bytea not null check (length(salt) = 32)
);
alter table private.visit_salt enable row level security;
revoke all on table private.visit_salt from public, anon, authenticated, service_role;

-- Today's people, as salted hashes, to count each one once. Deleted with the day.
create table if not exists private.visitors_today (
  day date not null,
  hash bytea not null check (length(hash) = 32),
  primary key (day, hash)
);
alter table private.visitors_today enable row level security;
revoke all on table private.visitors_today from public, anon, authenticated, service_role;

-- ── 4. The writer's role (C0) ─────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'visit_counter') then
    create role visit_counter nologin noinherit;
  end if;
end
$$;
-- postgres must be able to SET ROLE visit_counter to make it a function owner (PG 16+).
grant visit_counter to postgres;

grant usage on schema public to visit_counter;
grant usage on schema private to visit_counter;
grant execute on function private.visit_paths() to visit_counter;
grant execute on function private.visit_sources() to visit_counter;
grant select, insert, update on table public.visits_daily to visit_counter;
grant select, insert, update on table public.visit_days to visit_counter;
grant select on table private.visit_token to visit_counter;
grant select, insert, delete on table private.visit_salt to visit_counter;
grant select, insert, delete on table private.visitors_today to visit_counter;

drop policy if exists "counter reads visits" on public.visits_daily;
create policy "counter reads visits" on public.visits_daily for select to visit_counter using (true);
drop policy if exists "counter adds visits" on public.visits_daily;
create policy "counter adds visits" on public.visits_daily for insert to visit_counter with check (true);
drop policy if exists "counter counts visits" on public.visits_daily;
create policy "counter counts visits" on public.visits_daily for update to visit_counter using (true) with check (true);
drop policy if exists "counter reads days" on public.visit_days;
create policy "counter reads days" on public.visit_days for select to visit_counter using (true);
drop policy if exists "counter adds days" on public.visit_days;
create policy "counter adds days" on public.visit_days for insert to visit_counter with check (true);
drop policy if exists "counter counts days" on public.visit_days;
create policy "counter counts days" on public.visit_days for update to visit_counter using (true) with check (true);
drop policy if exists "counter reads the token hash" on private.visit_token;
create policy "counter reads the token hash" on private.visit_token for select to visit_counter using (true);
drop policy if exists "counter keeps the salt" on private.visit_salt;
create policy "counter keeps the salt" on private.visit_salt for all to visit_counter using (true) with check (true);
drop policy if exists "counter keeps today's people" on private.visitors_today;
create policy "counter keeps today's people" on private.visitors_today for all to visit_counter using (true) with check (true);

-- ── 5. record_visit (G2, G3, G4, L7, L8) ─────────────────────────────────────────
-- Called by the server's /v route only, with the publishable key (the API role anon)
-- and the server's token. Refused (42501) without the right token. Adds 1 to the page
-- view count (and to the entries when it is the first page of a visit), and 1 to the
-- day's people when the visitor's value is new today and the day's limit is not reached.
create or replace function public.record_visit(
  p_token text,
  p_path text,
  p_source text,
  p_entry boolean,
  p_visitor text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_path text;
  v_source text;
  v_salt bytea;
  v_people bigint;
  v_new integer;
begin
  if p_token is null or length(p_token) not between 32 and 128
     or not exists (
       select 1 from private.visit_token t where t.token_hash = sha256(convert_to(p_token, 'UTF8'))
     ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  -- A past day's people and salt are gone with the first call of a new day (L8).
  delete from private.visitors_today where day < v_today;
  delete from private.visit_salt where day < v_today;

  v_path := case when p_path = any (private.visit_paths()) then p_path else 'other' end;
  v_source := case when p_source = any (private.visit_sources()) then p_source else 'other' end;

  insert into public.visits_daily as d (day, path, source, views, entries)
  values (v_today, v_path, v_source, 1, case when coalesce(p_entry, false) then 1 else 0 end)
  on conflict (day, path, source) do update
    set views = d.views + 1, entries = d.entries + excluded.entries;

  -- People (L8): a 64-character hex value from the server, salted with today's salt.
  if p_visitor is not null and p_visitor ~ '^[0-9a-f]{64}$' then
    select v.people into v_people from public.visit_days v where v.day = v_today;
    if coalesce(v_people, 0) < 20000 then
      insert into private.visit_salt (day, salt)
      values (v_today, uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()))
      on conflict (day) do nothing;
      select s.salt into v_salt from private.visit_salt s where s.day = v_today;
      insert into private.visitors_today (day, hash)
      values (v_today, sha256(v_salt || decode(p_visitor, 'hex')))
      on conflict do nothing;
      get diagnostics v_new = row_count;
      if v_new = 1 then
        insert into public.visit_days as v (day, people) values (v_today, 1)
        on conflict (day) do update set people = v.people + 1;
      end if;
    end if;
  end if;
end;
$$;

grant create on schema public to visit_counter;
alter function public.record_visit(text, text, text, boolean, text) owner to visit_counter;
revoke create on schema public from visit_counter;
revoke all on function public.record_visit(text, text, text, boolean, text) from public, authenticated, service_role;
grant execute on function public.record_visit(text, text, text, boolean, text) to anon;

-- ── 6. admin_visits (C11, F): the Visitors page ──────────────────────────────────
-- For a member who passes the sign-in rule (owner or staff). Logged first, in the same
-- transaction. Every day of the range (Central dates, at most 400 days), the pages and
-- sources, the people, and the leads received (spam not counted) for "leads per 100
-- visits". Past days' people hashes are never read: only the counts.
grant select on table public.visits_daily to lead_admin;
grant select on table public.visit_days to lead_admin;
drop policy if exists "admin reads visits" on public.visits_daily;
create policy "admin reads visits" on public.visits_daily
  for select to lead_admin using ((select public.is_staff_mfa()));
drop policy if exists "admin reads visit days" on public.visit_days;
create policy "admin reads visit days" on public.visit_days
  for select to lead_admin using ((select public.is_staff_mfa()));

create or replace function public.admin_visits(p_from date, p_to date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then
    raise exception 'bad range' using errcode = '22023';
  end if;
  insert into public.audit_log (user_id, action, detail)
  values (private.staff_uid(), 'view_visitors', jsonb_build_object('from', p_from, 'to', p_to));
  return jsonb_build_object(
    'days', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'views', coalesce((select sum(d.views) from public.visits_daily d where d.day = g.day), 0),
        'entries', coalesce((select sum(d.entries) from public.visits_daily d where d.day = g.day), 0),
        'people', coalesce((select v.people from public.visit_days v where v.day = g.day), 0)
      ) order by g.day)
      from (select gs::date as day from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') gs) g
    ),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views, 'entries', p.entries)
                       order by p.views desc, p.path)
      from (
        select d.path, sum(d.views) as views, sum(d.entries) as entries
        from public.visits_daily d where d.day between p_from and p_to
        group by d.path
      ) p
    ), '[]'::jsonb),
    'sources', coalesce((
      select jsonb_agg(jsonb_build_object('source', s.source, 'views', s.views, 'entries', s.entries)
                       order by s.entries desc, s.views desc, s.source)
      from (
        select d.source, sum(d.views) as views, sum(d.entries) as entries
        from public.visits_daily d where d.day between p_from and p_to
        group by d.source
      ) s
    ), '[]'::jsonb),
    'leads', (
      select count(*) from public.leads l
      where l.status <> 'spam'
        and (l.created_at at time zone 'America/Chicago')::date between p_from and p_to
    )
  );
end;
$$;

grant create on schema public to lead_admin;
alter function public.admin_visits(date, date) owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_visits(date, date) from public, anon, service_role;
grant execute on function public.admin_visits(date, date) to authenticated;
