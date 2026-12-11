-- Rows like the live database has just before the Stage 4 migration
-- (20261211100512_admin_v2_delete_export.sql) is pushed, on top of the earlier rows files
-- (whose rows stay as they are, so their own checks still hold): work done in the
-- Stage 3 admin (a person, a follow-up date, a contact, a note, closed with an outcome),
-- and a lead with a note deleted in the SQL editor before Stage 4 (its log row has no
-- detail, and its note left its place in the notes' chain). Stand-in data: no real person.
-- Used by tests/db/harness.ts openDbInSteps() and, on the Supabase image, by
-- tests/db/live-rows/apply.mjs. Checked by tests/db/live-rows.test.ts.

-- Fixed stand-in ids, built here so the files hold no id-shaped literals
-- (tests/db/live-rows.test.ts builds the same ones).
create function pg_temp.person(n integer) returns uuid language sql immutable
  as $$ select ('5a000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.lead(n integer) returns uuid language sql immutable
  as $$ select ('1e000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

insert into public.leads (id, created_at, form, first_name, last_name, email, phone, service, status) values
  (pg_temp.lead(12), '2026-12-11 14:00:00+00', 'home',    'Lark',  'Vale', 'lark@example.test',  '214-555-0112', 'Payroll',     'new'),
  (pg_temp.lead(13), '2026-12-11 15:00:00+00', 'contact', 'Milo',  null,   'milo@example.test',  null,           'Bookkeeping', 'new');

-- Work done in the Stage 3 admin by the owner (the log rows and notes carry the owner's id).
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(1))::text, false);
update public.leads set assigned_to = pg_temp.person(1), follow_up_on = '2026-12-14' where id = pg_temp.lead(12);
insert into public.lead_notes (lead_id, author_id, kind, body) values
  (pg_temp.lead(12), pg_temp.person(1), 'no_answer', null),
  (pg_temp.lead(12), pg_temp.person(1), 'note', 'Wants a quote for 12 employees.'),
  (pg_temp.lead(13), pg_temp.person(1), 'note', 'Asked about monthly bookkeeping.');
update public.leads set status = 'closed', outcome = 'client' where id = pg_temp.lead(12);
select set_config('request.jwt.claims', '', false);

-- Lead 13 deleted in the SQL editor before Stage 4 (no person, no reason, no detail).
delete from public.leads where id = pg_temp.lead(13);

drop function pg_temp.person(integer);
drop function pg_temp.lead(integer);
