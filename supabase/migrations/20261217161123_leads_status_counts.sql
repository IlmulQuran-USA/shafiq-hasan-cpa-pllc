-- Admin v3, pull request C: status counts on the Leads page (docs/admin-v3-plan.md, C).
--
-- Read function only, expand only: public.admin_leads is replaced with the same 13
-- parameters, the same owner (lead_admin), rights and log row, and every key it returns
-- today unchanged. It adds one key, by_status: for each status, how many leads match the
-- other filters (search, form, service, person, dates, view) with no status, so each
-- status pill can say how many it would show. Computing it inside this call writes no
-- extra audit row (one call per status would write five). No table, column, policy,
-- grant or other function changes. The Leads page that is live while this is pushed
-- ignores the new key. The applied migrations are not edited. One transaction: if any
-- step fails, nothing is changed.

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
  v_by_status jsonb;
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

  -- New (pull request C): how many leads each status pill would show, with the other
  -- filters as they are and no status. One query, no row of its own in the log.
  select coalesce(jsonb_object_agg(s.status, s.n), '{}'::jsonb)
    into v_by_status
  from (
    select l.status, count(*) as n
    from public.leads l
    where l.id in (select private.matching_leads(p_search, null, p_form, p_service, p_person, p_unassigned,
                                                   p_from, p_to, p_view))
    group by l.status
  ) s;

  insert into public.audit_log (user_id, action, detail)
  values (v_me, 'view_list', jsonb_strip_nulls(jsonb_build_object(
    'view', v_view, 'status', p_status, 'form', p_form, 'service', p_service, 'person', p_person,
    'unassigned', case when p_unassigned then true end, 'from', p_from, 'to', p_to,
    'search', case when v_search is not null then true end,
    'sort', v_sort, 'dir', v_dir, 'page', v_page, 'size', v_size, 'rows', jsonb_array_length(v_rows))));

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'by_status', v_by_status,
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

grant create on schema public to lead_admin;
alter function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) owner to lead_admin;
revoke create on schema public from lead_admin;
revoke all on function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) from public, anon, service_role;
grant execute on function public.admin_leads(text, public.lead_status, text, text, uuid, boolean, date, date, text, text, text, integer, integer) to authenticated;
