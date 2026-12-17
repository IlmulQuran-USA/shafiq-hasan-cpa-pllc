-- Admin v3, pull request A: the visit counter also counts by country
-- (docs/admin-v3-plan.md section 4; the owner's brief of 2026-12-17).
--
-- What this migration guarantees:
-- 1. Counts only. visits_country_daily holds one row per day and country: the day, a
--    two-letter country code (from the fixed ISO 3166-1 list, or 'ZZ' for unknown) and
--    four counts. No column can hold an IP address, a browser string, a time of day, an
--    identifier, a lead or a visitor value. A country is never tied to a person.
-- 2. Bounded. A day has at most 250 country rows (249 codes and 'ZZ'), whatever is sent.
-- 3. record_visit keeps its five parameters and gains a sixth, p_country, with a default.
--    Postgres cannot add a parameter with "create or replace", and two functions of the
--    same name would leave the API unable to choose between them, so the five-parameter
--    function is dropped and the six-parameter one created in this transaction, with the
--    same owner (visit_counter), revokes and grant (execute for anon only). Afterwards
--    exactly one record_visit exists. The call the live site makes today (five named
--    parameters) resolves to it unchanged. Its present behaviour does not change by a
--    line; the country row is added beside it: +1 view, +1 entry when p_entry is true,
--    and +1 people only when the visitor value was new today (the same moment
--    visit_days.people rises).
-- 4. record_lead_country(p_token, p_country) adds 1 to the leads of the day's country row.
--    Built like record_visit: the same token check, security definer, owned by
--    visit_counter, execute for anon only.
-- 5. admin_visits returns one more key, "countries", for the range: each country with its
--    views, entries, people and leads, largest first. Only a key is added; its owner,
--    rights and log row are unchanged.
--
-- Expand only: a new table, two new functions, record_visit with one more parameter, and
-- one more key in admin_visits. The app that is live while this is pushed keeps working
-- (tests/db/visits-country.test.ts). The applied migrations are not edited. The whole
-- file is one transaction: if any step fails, nothing is changed.

-- ── 1. The country codes ─────────────────────────────────────────────────────────
-- ISO 3166-1 alpha-2, the 249 officially assigned codes (tests/db/visits-country.test.ts
-- checks the count, the order and that no code repeats). Anything else is counted as 'ZZ'
-- (unknown), including codes some services use outside the standard, such as XK.
create or replace function private.visit_countries()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ',
    'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ', 'BR', 'BS',
    'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN',
    'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC', 'EE',
    'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF',
    'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS', 'GT', 'GU', 'GW', 'GY', 'HK', 'HM',
    'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM',
    'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC',
    'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK',
    'ML', 'MM', 'MN', 'MO', 'MP', 'MQ', 'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA',
    'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG',
    'PH', 'PK', 'PL', 'PM', 'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU', 'RW',
    'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS',
    'ST', 'SV', 'SX', 'SY', 'SZ', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO',
    'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UM', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VI',
    'VN', 'VU', 'WF', 'WS', 'YE', 'YT', 'ZA', 'ZM', 'ZW'
  ]::text[]
$$;
revoke all on function private.visit_countries() from public, anon, authenticated, service_role;

-- ── 2. The counts by country ─────────────────────────────────────────────────────
create table if not exists public.visits_country_daily (
  day date not null,
  country text not null check (country = any (private.visit_countries()) or country = 'ZZ'),
  views bigint not null default 0 check (views >= 0),
  entries bigint not null default 0 check (entries >= 0 and entries <= views),
  people bigint not null default 0 check (people >= 0),
  leads bigint not null default 0 check (leads >= 0),
  primary key (day, country)
);
alter table public.visits_country_daily enable row level security;
revoke all on table public.visits_country_daily from anon, authenticated, service_role;

-- The writer (visit_counter), as for visits_daily.
grant execute on function private.visit_countries() to visit_counter;
grant select, insert, update on table public.visits_country_daily to visit_counter;
drop policy if exists "counter reads countries" on public.visits_country_daily;
create policy "counter reads countries" on public.visits_country_daily
  for select to visit_counter using (true);
drop policy if exists "counter adds countries" on public.visits_country_daily;
create policy "counter adds countries" on public.visits_country_daily
  for insert to visit_counter with check (true);
drop policy if exists "counter counts countries" on public.visits_country_daily;
create policy "counter counts countries" on public.visits_country_daily
  for update to visit_counter using (true) with check (true);

-- The reader (lead_admin, under the sign-in rule), as for visits_daily.
grant select on table public.visits_country_daily to lead_admin;
drop policy if exists "admin reads countries" on public.visits_country_daily;
create policy "admin reads countries" on public.visits_country_daily
  for select to lead_admin using ((select public.is_staff_mfa()));

-- ── 3. record_visit with the country ─────────────────────────────────────────────
-- The five-parameter function goes, the six-parameter one comes, in this transaction.
drop function if exists public.record_visit(text, text, text, boolean, text);

create function public.record_visit(
  p_token text,
  p_path text,
  p_source text,
  p_entry boolean,
  p_visitor text default null,
  p_country text default null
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
  v_country text;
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
  -- Added: the country, from the fixed list, or 'ZZ' (unknown).
  v_country := case when p_country = any (private.visit_countries()) then p_country else 'ZZ' end;

  insert into public.visits_daily as d (day, path, source, views, entries)
  values (v_today, v_path, v_source, 1, case when coalesce(p_entry, false) then 1 else 0 end)
  on conflict (day, path, source) do update
    set views = d.views + 1, entries = d.entries + excluded.entries;

  -- Added: the same view and entry, counted by country.
  insert into public.visits_country_daily as c (day, country, views, entries)
  values (v_today, v_country, 1, case when coalesce(p_entry, false) then 1 else 0 end)
  on conflict (day, country) do update
    set views = c.views + 1, entries = c.entries + excluded.entries;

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
        -- Added: at the same moment, one more person for the country (no value kept with it).
        update public.visits_country_daily c set people = c.people + 1
        where c.day = v_today and c.country = v_country;
      end if;
    end if;
  end if;
end;
$$;

grant create on schema public to visit_counter;
alter function public.record_visit(text, text, text, boolean, text, text) owner to visit_counter;
revoke all on function public.record_visit(text, text, text, boolean, text, text)
  from public, authenticated, service_role;
grant execute on function public.record_visit(text, text, text, boolean, text, text) to anon;

-- ── 4. record_lead_country ───────────────────────────────────────────────────────
-- Called by the lead form's Server Action after the lead is stored, only while the
-- counter is on (recordLeadCountry in src/lib/visits/record.ts). Adds 1 to the leads of today's row
-- for the country. The lead itself is not touched or named: the count is not tied to it.
create or replace function public.record_lead_country(p_token text, p_country text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Chicago')::date;
  v_country text;
begin
  if p_token is null or length(p_token) not between 32 and 128
     or not exists (
       select 1 from private.visit_token t where t.token_hash = sha256(convert_to(p_token, 'UTF8'))
     ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_country := case when p_country = any (private.visit_countries()) then p_country else 'ZZ' end;
  insert into public.visits_country_daily as c (day, country, leads)
  values (v_today, v_country, 1)
  on conflict (day, country) do update set leads = c.leads + 1;
end;
$$;

alter function public.record_lead_country(text, text) owner to visit_counter;
revoke create on schema public from visit_counter;
revoke all on function public.record_lead_country(text, text) from public, authenticated, service_role;
grant execute on function public.record_lead_country(text, text) to anon;

-- ── 5. admin_visits: one more key, "countries" ───────────────────────────────────
-- Unchanged but for the "countries" key at the end. Same owner (lead_admin), rights and log.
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
    ),
    -- Added: by country over the range, largest first ('ZZ', unknown, counted like any other).
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country', c.country, 'views', c.views, 'entries', c.entries, 'people', c.people, 'leads', c.leads
      ) order by c.views desc, c.leads desc, c.country)
      from (
        select x.country, sum(x.views) as views, sum(x.entries) as entries,
               sum(x.people) as people, sum(x.leads) as leads
        from public.visits_country_daily x where x.day between p_from and p_to
        group by x.country
      ) c
    ), '[]'::jsonb)
  );
end;
$$;

grant create on schema public to lead_admin;
alter function public.admin_visits(date, date) owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_visits(date, date) from public, anon, service_role;
grant execute on function public.admin_visits(date, date) to authenticated;
