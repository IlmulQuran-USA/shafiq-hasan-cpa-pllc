-- Rows like the live database has just before the Stage 2 migration
-- (20261210113453_admin_v2_roles_log.sql) is pushed: the schema of the two Phase 5
-- migrations, one staff member, the test leads in every status (two closed, notes on
-- some), and the log rows Phase 5 wrote. Stand-in data: no real person.
-- Used by tests/db/harness.ts openDbInSteps() and, on the Supabase image, by
-- tests/db/live-rows/apply.mjs. Checked by tests/db/live-rows.test.ts.

-- Fixed stand-in ids, built here so the files hold no id-shaped literals
-- (tests/db/live-rows.test.ts builds the same ones).
create function pg_temp.person(n integer) returns uuid language sql immutable
  as $$ select ('5a000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.lead(n integer) returns uuid language sql immutable
  as $$ select ('1e000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- The one staff account, and an account that is not staff (a person who never joined).
insert into auth.users (id, email) values
  (pg_temp.person(1), 'front.desk@example.test'),
  (pg_temp.person(2), 'not.staff@example.test');
insert into public.staff (user_id, full_name, created_at) values
  (pg_temp.person(1), 'Front Desk', '2026-12-09 15:00:00+00');

-- The test leads: every status, every form; a phone-only lead; notes on three.
insert into public.leads (id, created_at, form, first_name, last_name, company, email, phone, service, message, status, staff_note) values
  (pg_temp.lead(1), '2026-12-08 14:00:00+00', 'contact',  'Avery',  'Stone', null,          'avery@example.test',  '214-555-0101', 'Tax Preparation', 'Hello',   'new',       null),
  (pg_temp.lead(2), '2026-12-08 15:00:00+00', 'home',     'Blake',  null,    'Blake LLC',   'blake@example.test',  null,           'Payroll',         null,      'new',       null),
  (pg_temp.lead(3), '2026-12-08 16:00:00+00', 'callback', 'Casey',  'Reed',  null,          null,                  '(214) 555-0103', null,            null,      'contacted', 'Left a message on Tuesday.'),
  (pg_temp.lead(4), '2026-12-09 14:00:00+00', 'contact',  'Devon',  'Hale',  'Hale Co',     'devon@example.test',  '214-555-0104', 'Bookkeeping',     'Please call', 'booked', null),
  (pg_temp.lead(5), '2026-12-09 15:00:00+00', 'home',     'Emery',  null,    null,          'emery@example.test',  null,           'Tax Preparation', null,      'closed',    'Signed the engagement letter.'),
  (pg_temp.lead(6), '2026-12-09 16:00:00+00', 'contact',  'Finley', 'Cole',  null,          'finley@example.test', '214-555-0106', null,              null,      'closed',    null),
  (pg_temp.lead(7), '2026-12-10 14:00:00+00', 'contact',  'Spam',   null,    null,          'spam@example.test',   null,           null,              'Buy now', 'spam',      null);

-- The log Phase 5 wrote: reads by the functions, changes by the trigger (one change made
-- in the SQL editor, with no person), and a test lead deleted in the SQL editor.
insert into public.audit_log (at, user_id, action, lead_id, detail) values
  ('2026-12-09 15:10:00+00', pg_temp.person(1), 'view_list',      null, '{"page": 1, "rows": 8, "status": null}'),
  ('2026-12-09 15:11:00+00', pg_temp.person(1), 'view_lead',      pg_temp.lead(3), '{}'),
  ('2026-12-09 15:12:00+00', pg_temp.person(1), 'status_changed', pg_temp.lead(3), '{"from": "new", "to": "contacted"}'),
  ('2026-12-09 15:12:00+00', pg_temp.person(1), 'note_changed',   pg_temp.lead(3), '{}'),
  ('2026-12-09 16:00:00+00', pg_temp.person(1), 'status_changed', pg_temp.lead(5), '{"from": "new", "to": "closed"}'),
  ('2026-12-09 16:01:00+00', pg_temp.person(1), 'note_changed',   pg_temp.lead(5), '{}'),
  ('2026-12-09 16:30:00+00', null,                                   'status_changed', pg_temp.lead(6), '{"from": "new", "to": "closed"}'),
  ('2026-12-10 09:00:00+00', null,                                   'deleted',        pg_temp.lead(99), '{}'),
  ('2026-12-10 10:00:00+00', pg_temp.person(1), 'export',         null, '{"rows": 7, "status": null}'),
  ('2026-12-10 10:05:00+00', pg_temp.person(1), 'view_audit',     null, '{"page": 1}');

drop function pg_temp.person(integer);
drop function pg_temp.lead(integer);
