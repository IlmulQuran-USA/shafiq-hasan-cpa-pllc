-- Admin v3, pull request B: the new Dashboard (docs/admin-v3-plan.md sections 2 and 4).
--
-- Read function only, expand only: public.admin_dashboard is replaced with the same seven
-- parameters, the same owner (lead_admin), rights and log row, and every key it returns
-- today unchanged, line for line. It only adds keys: range_cards, before, status_days,
-- contacts, countries, sources_days, pages, grid, follow_ups and people_status (owners
-- only, null for staff, as "people"). No table, column, policy, grant or other function
-- changes. The Dashboard that is live while this is pushed reads only the old keys and
-- ignores the new ones (tests/db/live-rows.test.ts). The applied migrations are not
-- edited. The whole file is one transaction: if any step fails, nothing is changed.
--
-- Bounded as before: the range is at most 400 days back; the period before has the
-- range's length (so at most 801 days back), ten pages, seven follow-up days, a 7 × 8 grid.
-- It reads visits_country_daily (pull request A), which lead_admin already reads.

create or replace function public.admin_dashboard(
  p_week_start date,
  p_week_end date,
  p_new_before timestamptz,
  p_from date,
  p_form text default null,
  p_service text default null,
  p_heard text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := private.firm_today();
  v_me uuid := private.staff_uid();
  v_owner boolean := public.is_owner_mfa();
  -- The week before has the same length as this one.
  v_last_start date := p_week_start - (p_week_end - p_week_start + 1);
  -- Day boundaries as instants (Central time), so the indexes on created_at are used.
  v_this_from timestamptz := p_week_start::timestamp at time zone 'America/Chicago';
  v_this_to timestamptz := (p_week_end + 1)::timestamp at time zone 'America/Chicago';
  v_last_from timestamptz := v_last_start::timestamp at time zone 'America/Chicago';
  v_range_from timestamptz := p_from::timestamp at time zone 'America/Chicago';
  v_range_to timestamptz := (v_today + 1)::timestamp at time zone 'America/Chicago';
  v_filtered boolean := coalesce(p_form, p_service, p_heard) is not null;
  v_contact_kinds constant public.note_kind[] := array['no_answer', 'voicemail', 'emailed', 'spoke']::public.note_kind[];
  -- Admin v3: the period before the range, of the same length (its last day is p_from - 1).
  v_before_start date := p_from - (v_today - p_from + 1);
  v_before_from timestamptz := (p_from - (v_today - p_from + 1))::timestamp at time zone 'America/Chicago';
begin
  if not public.is_staff_mfa() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_week_start is null or p_week_end is null or p_new_before is null or p_from is null
     or p_week_end < p_week_start or p_week_end - p_week_start > 6
     or p_week_start > v_today or p_week_start < v_today - 400
     or p_from > v_today or p_from < v_today - 400
     or p_new_before > now() + interval '1 minute'
     or (p_form is not null and p_form not in ('contact', 'home', 'callback'))
     or char_length(p_service) > 200 or char_length(p_heard) > 200 then
    raise exception 'bad range' using errcode = '22023';
  end if;

  insert into public.audit_log (user_id, action, detail)
  values (
    v_me,
    'view_dashboard',
    jsonb_build_object('week', p_week_start, 'from', p_from)
      || jsonb_strip_nulls(jsonb_build_object(
           'form', p_form, 'service', p_service, 'heard', p_heard))
  );

  return jsonb_build_object(
    'today', v_today,
    'any_leads', exists (select 1 from public.leads),

    -- 4.1: the leads received this week and the week before, by where they are now.
    'cards', (
      select jsonb_object_agg(c.name, c.counts)
      from (
        select w.name, jsonb_build_object(
          'new', count(l.id) filter (where l.status = 'new'),
          'contacted', count(l.id) filter (where l.status = 'contacted'),
          'booked', count(l.id) filter (where l.status = 'booked'),
          'closed', count(l.id) filter (where l.status = 'closed'),
          'clients', count(l.id) filter (where l.status = 'closed' and l.outcome = 'client'),
          'spam', count(l.id) filter (where l.status = 'spam'),
          'total', count(l.id) filter (where l.status <> 'spam')
        ) as counts
        from (values ('this', v_this_from, v_this_to), ('last', v_last_from, v_this_from)) w(name, a, b)
        left join public.leads l on l.created_at >= w.a and l.created_at < w.b
        group by w.name
      ) c
    ),

    -- 4.2, 4.3: needs attention, each with its count and the five that waited longest.
    'attention', jsonb_build_object(
      'new_late', jsonb_build_object(
        'count', (select count(*) from public.leads l where l.status = 'new' and l.created_at < p_new_before),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'at', x.created_at)
                           order by x.created_at, x.id)
          from (
            select l.id, concat_ws(' ', l.first_name, l.last_name) as name, l.created_at
            from public.leads l
            where l.status = 'new' and l.created_at < p_new_before
            order by l.created_at, l.id
            limit 5
          ) x
        ), '[]'::jsonb)
      ),
      'overdue', jsonb_build_object(
        'count', (select count(*) from public.leads l
                  where l.follow_up_on < v_today and l.status not in ('closed', 'spam')),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'on', x.follow_up_on, 'person', x.person)
                           order by x.follow_up_on, x.created_at, x.id)
          from (
            select l.id, concat_ws(' ', l.first_name, l.last_name) as name, l.follow_up_on, l.created_at,
                   p.full_name as person
            from public.leads l
            left join public.people p on p.user_id = l.assigned_to
            where l.follow_up_on < v_today and l.status not in ('closed', 'spam')
            order by l.follow_up_on, l.created_at, l.id
            limit 5
          ) x
        ), '[]'::jsonb)
      ),
      'unassigned', jsonb_build_object(
        'count', (select count(*) from public.leads l
                  where l.assigned_to is null and l.status not in ('closed', 'spam')),
        'items', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'at', x.created_at)
                           order by x.created_at, x.id)
          from (
            select l.id, concat_ws(' ', l.first_name, l.last_name) as name, l.created_at
            from public.leads l
            where l.assigned_to is null and l.status not in ('closed', 'spam')
            order by l.created_at, l.id
            limit 5
          ) x
        ), '[]'::jsonb)
      )
    ),

    -- 4.4, 4.5: the charts' series over the range (spam left out, except by status).
    'days', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'leads', (select count(*) from public.leads l
                  where l.status <> 'spam'
                    and l.created_at >= g.day::timestamp at time zone 'America/Chicago'
                    and l.created_at < (g.day + 1)::timestamp at time zone 'America/Chicago'),
        'visits', coalesce((select sum(d.entries) from public.visits_daily d where d.day = g.day), 0),
        'people', coalesce((select v.people from public.visit_days v where v.day = g.day), 0)
      ) order by g.day)
      from (select gs::date as day from generate_series(p_from::timestamp, v_today::timestamp, interval '1 day') gs) g
    ),
    'by_form', (
      select jsonb_agg(jsonb_build_object('key', f.form, 'count', (
        select count(*) from public.leads l
        where l.form = f.form and l.status <> 'spam' and l.created_at >= v_range_from and l.created_at < v_range_to
      )) order by f.n)
      from (values (1, 'contact'), (2, 'home'), (3, 'callback')) f(n, form)
    ),
    'by_status', (
      select jsonb_agg(jsonb_build_object('key', s.status, 'count', (
        select count(*) from public.leads l
        where l.status = s.status and l.created_at >= v_range_from and l.created_at < v_range_to
      )) order by s.status)
      from unnest(enum_range(null::public.lead_status)) s(status)
    ),
    'by_service', coalesce((
      select jsonb_agg(jsonb_build_object('key', x.k, 'count', x.n) order by x.n desc, x.k nulls last)
      from (
        select nullif(btrim(l.service), '') as k, count(*) as n
        from public.leads l
        where l.status <> 'spam' and l.created_at >= v_range_from and l.created_at < v_range_to
        group by 1
      ) x
    ), '[]'::jsonb),
    'by_heard', coalesce((
      select jsonb_agg(jsonb_build_object('key', x.k, 'count', x.n) order by x.n desc, x.k nulls last)
      from (
        select nullif(btrim(l.heard_from), '') as k, count(*) as n
        from public.leads l
        where l.status <> 'spam' and l.created_at >= v_range_from and l.created_at < v_range_to
        group by 1
      ) x
    ), '[]'::jsonb),

    -- L5: received and first contact of each lead of this week and the week before.
    'first_contact', coalesce((
      select jsonb_agg(jsonb_build_object(
        'week', case when l.created_at >= v_this_from then 'this' else 'last' end,
        'received', l.created_at,
        'contacted', (select min(n.at) from public.lead_notes n
                      where n.lead_id = l.id and n.kind = any (v_contact_kinds))
      ) order by l.created_at)
      from public.leads l
      where l.status <> 'spam' and l.created_at >= v_last_from and l.created_at < v_this_to
    ), '[]'::jsonb),

    -- 4.6: per person, open leads and overdue follow-ups. The owner only (F).
    'people', case when v_owner then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'name', p.full_name, 'open', o.open, 'overdue', o.overdue, 'due_today', o.due_today
      ) order by lower(p.full_name), p.user_id)
      from public.people p
      cross join lateral (
        select count(*) filter (where l.status not in ('closed', 'spam')) as open,
               count(*) filter (where l.status not in ('closed', 'spam') and l.follow_up_on < v_today) as overdue,
               count(*) filter (where l.status not in ('closed', 'spam') and l.follow_up_on = v_today) as due_today
        from public.leads l
        where l.assigned_to = p.user_id
      ) o
      where o.open > 0 or exists (select 1 from public.staff s where s.user_id = p.user_id)
    ), '[]'::jsonb) end,

    -- 4.8: the caller's own numbers.
    'mine', (
      select jsonb_build_object(
        'open', count(*) filter (where l.status not in ('closed', 'spam')),
        'overdue', count(*) filter (where l.status not in ('closed', 'spam') and l.follow_up_on < v_today),
        'due_today', count(*) filter (where l.status not in ('closed', 'spam') and l.follow_up_on = v_today),
        'contacts_this', (select count(*) from public.lead_notes n
                          where n.author_id = v_me and n.kind = any (v_contact_kinds)
                            and n.at >= v_this_from and n.at < v_this_to),
        'contacts_last', (select count(*) from public.lead_notes n
                          where n.author_id = v_me and n.kind = any (v_contact_kinds)
                            and n.at >= v_last_from and n.at < v_this_from)
      )
      from public.leads l
      where l.assigned_to = v_me
    ),

    -- 4.7: the ten newest leads, spam left out; a chart's filter narrows them to the
    -- chart's range. An empty service or heard-from means "not given". (The status
    -- chart and the points in time link to the Leads list, which filters by status
    -- and by date itself.)
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'form', x.form, 'status', x.status, 'service', x.service,
        'at', x.created_at, 'person', x.person
      ) order by x.created_at desc, x.id desc)
      from (
        select l.id, concat_ws(' ', l.first_name, l.last_name) as name, l.form, l.status, l.service,
               l.created_at, p.full_name as person
        from public.leads l
        left join public.people p on p.user_id = l.assigned_to
        where l.status <> 'spam'
          and (p_form is null or l.form = p_form)
          and (p_service is null or nullif(btrim(l.service), '') is not distinct from nullif(p_service, ''))
          and (p_heard is null or nullif(btrim(l.heard_from), '') is not distinct from nullif(p_heard, ''))
          and (not v_filtered or (l.created_at >= v_range_from and l.created_at < v_range_to))
        order by l.created_at desc, l.id desc
        limit 10
      ) x
    ), '[]'::jsonb),
    'recent_total', (
      select count(*)
      from public.leads l
      where l.status <> 'spam'
        and (p_form is null or l.form = p_form)
        and (p_service is null or nullif(btrim(l.service), '') is not distinct from nullif(p_service, ''))
        and (p_heard is null or nullif(btrim(l.heard_from), '') is not distinct from nullif(p_heard, ''))
        and (not v_filtered or (l.created_at >= v_range_from and l.created_at < v_range_to))
    ),
    -- ── Admin v3 (docs/admin-v3-plan.md section 2): added keys only ─────────────────
    -- The number tiles over the range and the period before, by where the leads are now.
    'range_cards', (
      select jsonb_object_agg(c.name, c.counts)
      from (
        select w.name, jsonb_build_object(
          'new', count(l.id) filter (where l.status = 'new'),
          'contacted', count(l.id) filter (where l.status = 'contacted'),
          'booked', count(l.id) filter (where l.status = 'booked'),
          'closed', count(l.id) filter (where l.status = 'closed'),
          'clients', count(l.id) filter (where l.status = 'closed' and l.outcome = 'client'),
          'spam', count(l.id) filter (where l.status = 'spam'),
          'total', count(l.id) filter (where l.status <> 'spam')
        ) as counts
        from (values ('this', v_range_from, v_range_to), ('before', v_before_from, v_range_from)) w(name, a, b)
        left join public.leads l on l.created_at >= w.a and l.created_at < w.b
        group by w.name
      ) c
    ),
    -- The period before, day by day, as "days" has the range (the line on Leads over time).
    'before', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day,
        'leads', (select count(*) from public.leads l
                  where l.status <> 'spam'
                    and l.created_at >= g.day::timestamp at time zone 'America/Chicago'
                    and l.created_at < (g.day + 1)::timestamp at time zone 'America/Chicago'),
        'visits', coalesce((select sum(d.entries) from public.visits_daily d where d.day = g.day), 0),
        'people', coalesce((select v.people from public.visit_days v where v.day = g.day), 0)
      ) order by g.day)
      from (select gs::date as day
            from generate_series(v_before_start::timestamp, (p_from - 1)::timestamp, interval '1 day') gs) g
    ),
    -- Each day of the range, its leads by where they are now (the tiles' sparklines).
    'status_days', (
      select jsonb_agg(jsonb_build_object(
        'day', g.day, 'new', s.new, 'contacted', s.contacted, 'booked', s.booked, 'closed', s.closed
      ) order by g.day)
      from (select gs::date as day from generate_series(p_from::timestamp, v_today::timestamp, interval '1 day') gs) g
      cross join lateral (
        select count(*) filter (where l.status = 'new') as new,
               count(*) filter (where l.status = 'contacted') as contacted,
               count(*) filter (where l.status = 'booked') as booked,
               count(*) filter (where l.status = 'closed') as closed
        from public.leads l
        where l.created_at >= g.day::timestamp at time zone 'America/Chicago'
          and l.created_at < (g.day + 1)::timestamp at time zone 'America/Chicago'
      ) s
    ),
    -- L5 over the range and the period before: received and first contact of each lead.
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'period', case when l.created_at >= v_range_from then 'this' else 'before' end,
        'received', l.created_at,
        'contacted', (select min(n.at) from public.lead_notes n
                      where n.lead_id = l.id and n.kind = any (v_contact_kinds))
      ) order by l.created_at)
      from public.leads l
      where l.status <> 'spam' and l.created_at >= v_before_from and l.created_at < v_range_to
    ), '[]'::jsonb),
    -- Visits by country over the range (Admin v3 A's table), largest first.
    'countries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country', c.country, 'views', c.views, 'entries', c.entries, 'people', c.people, 'leads', c.leads
      ) order by c.people desc, c.views desc, c.leads desc, c.country)
      from (
        select x.country, sum(x.views) as views, sum(x.entries) as entries,
               sum(x.people) as people, sum(x.leads) as leads
        from public.visits_country_daily x where x.day between p_from and v_today
        group by x.country
      ) c
    ), '[]'::jsonb),
    -- Visits (first pages) a day by source over the range; the app groups the sources.
    'sources_days', coalesce((
      select jsonb_agg(jsonb_build_object('day', s.day, 'source', s.source, 'visits', s.visits)
                       order by s.day, s.source)
      from (
        select d.day, d.source, sum(d.entries) as visits
        from public.visits_daily d where d.day between p_from and v_today
        group by d.day, d.source
        having sum(d.entries) > 0
      ) s
    ), '[]'::jsonb),
    -- The ten pages seen most over the range.
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object('path', p.path, 'views', p.views) order by p.views desc, p.path)
      from (
        select d.path, sum(d.views) as views
        from public.visits_daily d where d.day between p_from and v_today
        group by d.path
        order by 2 desc, 1
        limit 10
      ) p
    ), '[]'::jsonb),
    -- When leads arrive: weekday (1 Monday … 7 Sunday) × 3-hour block (0 … 7), Central time.
    'grid', coalesce((
      select jsonb_agg(jsonb_build_object('dow', x.dow, 'block', x.block, 'count', x.n) order by x.dow, x.block)
      from (
        select extract(isodow from l.created_at at time zone 'America/Chicago')::int as dow,
               extract(hour from l.created_at at time zone 'America/Chicago')::int / 3 as block,
               count(*) as n
        from public.leads l
        where l.status <> 'spam' and l.created_at >= v_range_from and l.created_at < v_range_to
        group by 1, 2
      ) x
    ), '[]'::jsonb),
    -- Follow-ups of open leads on each of the next seven days (today first).
    'follow_ups', (
      select jsonb_agg(jsonb_build_object('on', g.day, 'count', (
        select count(*) from public.leads l
        where l.follow_up_on = g.day and l.status not in ('closed', 'spam')
      )) order by g.day)
      from (select gs::date as day from generate_series(v_today::timestamp, (v_today + 6)::timestamp, interval '1 day') gs) g
    ),
    -- Per person, their leads by where they are now (spam left out). The owner only (F).
    'people_status', case when v_owner then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.user_id, 'name', p.full_name,
        'new', o.new, 'contacted', o.contacted, 'booked', o.booked, 'closed', o.closed
      ) order by lower(p.full_name), p.user_id)
      from public.people p
      cross join lateral (
        select count(*) filter (where l.status = 'new') as new,
               count(*) filter (where l.status = 'contacted') as contacted,
               count(*) filter (where l.status = 'booked') as booked,
               count(*) filter (where l.status = 'closed') as closed
        from public.leads l
        where l.assigned_to = p.user_id
      ) o
      where o.new + o.contacted + o.booked + o.closed > 0
         or exists (select 1 from public.staff s where s.user_id = p.user_id)
    ), '[]'::jsonb) end
  );
end;
$$;

grant create on schema public to lead_admin;
alter function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  from public, anon, service_role;
grant execute on function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  to authenticated;
