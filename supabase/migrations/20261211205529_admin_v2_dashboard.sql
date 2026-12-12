-- Admin v2, Stage 7: the Dashboard (docs/admin-v2-plan.md B, C11, H, L5, L9, F, I;
-- checklist A rows 4.1 to 4.8).
--
-- Read functions only, expand only: one new function, public.admin_dashboard. No table,
-- column, policy or existing function changes, and no row is written except the
-- view_dashboard log row (an action the log has allowed since Stage 2). The app that is
-- live while this is pushed never calls it. The whole file is one transaction.
--
-- What this migration guarantees:
-- 1. Only a member who passes the sign-in rule (owner or staff, F) gets an answer, and
--    the read is logged as view_dashboard in the same transaction. No row, no data.
-- 2. The per-person table goes to the owner only: for staff the answer holds null there,
--    so it never leaves the database.
-- 3. Office time stays in the app (C11): "New for more than one business day" is
--    8 office hours (N-D3) after the lead arrived, with the firm's hours and holidays
--    (L9) from content/site.json. The app sends the resulting instant (p_new_before);
--    the database only compares. "Overdue" is the rule the Leads list already uses
--    (a follow-up date before today, Central time), so both pages count the same leads.
-- 4. Time to first contact (L5): the database gives each lead's received time and its
--    first contact entry; the app counts the office hours between them.
-- 5. Bounded: the week is at most 7 days, the chart range at most 400 days back, ten
--    recent leads and five per "needs attention" list.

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
    )
  );
end;
$$;

-- lead_admin already reads leads, lead_notes, people, staff, visits_daily, visit_days
-- and writes audit_log (Stages 2, 3 and 6); it gets no new right. As before, CREATE on
-- public only for the ownership statement.
grant create on schema public to lead_admin;
alter function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  from public, anon, service_role;
grant execute on function public.admin_dashboard(date, date, timestamptz, date, text, text, text)
  to authenticated;
