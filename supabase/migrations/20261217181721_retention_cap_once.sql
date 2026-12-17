-- The retention run's cap of 200 a day holds whatever plan Postgres picks.
--
-- 20261215111104_after_v2_retention.sql deletes `where l.id in (select ... limit 200 for
-- update)`. When the planner turns that into a nested loop that runs the subquery again for
-- each lead, FOR UPDATE skips the leads this same delete has already taken, so the "oldest
-- 200" slide forward and every lead past the cutoff goes. The run table's check (deleted at
-- most 200) then refuses the count and the whole run rolls back: no lead is lost, but on a
-- day with more than 200 leads past the cutoff the run fails. Seen on CI's Postgres image
-- (tests/db/retention.test.ts, 250 and 1700 deleted, 23514); reproduced on PGlite by turning
-- off the other join plans (the test "the cap holds whatever plan the database picks").
--
-- The fix: the same function, the same answers, the same grants; only the delete changes:
-- the 200 ids are chosen once, as an array, before anything is deleted.
-- Expand-only: create or replace keeps the owner and grants; they are stated again below.

create or replace function private.retention_run_for(p_day date)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_months integer;
  v_changed date;
  v_n integer := 0;
begin
  if p_day is null then
    raise exception 'a day' using errcode = '22023';
  end if;
  select f.retention_months, f.retention_changed_on into v_months, v_changed from public.firm_settings f where f.id;
  if v_months is null then
    return jsonb_build_object('on', false, 'months', null, 'deleted', 0, 'week', 0);
  end if;
  if v_changed is null or p_day > v_changed then
    insert into private.retention_run (day) values (p_day) on conflict (day) do nothing;
    if found then
      perform set_config('app.delete_reason', 'retention', true);
      -- The 200 are chosen once (an array the planner computes before the delete), not in
      -- an IN (...) the planner may join and run again per lead: run again, FOR UPDATE skipped
      -- the leads this delete had already taken and the 200 slid forward.
      delete from public.leads l
      where l.id = any (array(
        select d.id from public.leads d
        where d.created_at < private.retention_cutoff(p_day, v_months)
        order by d.created_at, d.id
        limit 200
        for update
      ));
      get diagnostics v_n = row_count;
      perform set_config('app.delete_reason', '', true);
      update private.retention_run set deleted = v_n where day = p_day;
    end if;
  end if;
  return jsonb_build_object('on', true, 'months', v_months, 'deleted', v_n,
                            'week', private.retention_ahead(p_day + 1, 7));
end;
$$;
revoke all on function private.retention_run_for(date) from public, anon, authenticated, service_role;
grant execute on function private.retention_run_for(date) to daily_job;
