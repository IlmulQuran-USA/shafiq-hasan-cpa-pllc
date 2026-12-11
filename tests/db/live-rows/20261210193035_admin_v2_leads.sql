-- Rows like the live database has just before the Stage 3 migration
-- (20261210193035_admin_v2_leads.sql) is pushed, on top of the Stage 2 rows file (whose
-- rows stay as they are, so its own checks still hold): new leads, two of them sharing an
-- email or a phone with an older one, work done in the Stage 2 admin by the owner, and a
-- note changed in the SQL editor. Stand-in data: no real person.
-- Used by tests/db/harness.ts openDbInSteps() and, on the Supabase image, by
-- tests/db/live-rows/apply.mjs. Checked by tests/db/live-rows.test.ts.

-- Fixed stand-in ids, built here so the files hold no id-shaped literals
-- (tests/db/live-rows.test.ts builds the same ones).
create function pg_temp.person(n integer) returns uuid language sql immutable
  as $$ select ('5a000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.lead(n integer) returns uuid language sql immutable
  as $$ select ('1e000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- New requests: Harper typed Avery's phone with the country code, and has a note that no
-- log row speaks of; Indigo used Avery's email in other letters with a space; Jules and
-- Kai are new.
insert into public.leads (id, created_at, form, first_name, last_name, email, phone, service, status, staff_note) values
  (pg_temp.lead(8),  '2026-12-10 15:00:00+00', 'contact',  'Harper', null,   null,                  '+1 (214) 555-0101', 'Tax Preparation', 'new',       'Asked for a call after 5 pm.'),
  (pg_temp.lead(9),  '2026-12-10 16:00:00+00', 'home',     'Indigo', 'Park', 'AVERY@example.test ', null,                'Payroll',         'contacted', null),
  (pg_temp.lead(10), '2026-12-10 17:00:00+00', 'callback', 'Jules',  null,   null,                  '214-555-0110',      null,              'new',       null),
  (pg_temp.lead(11), '2026-12-10 18:00:00+00', 'contact',  'Kai',    'Moss', 'kai@example.test',    null,                'Bookkeeping',     'contacted', null);

-- Work done in the Stage 2 admin by the owner (the log rows carry the owner's id).
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.person(1))::text, false);
update public.leads set staff_note = 'Prefers email.' where id = pg_temp.lead(9);
update public.leads set status = 'closed', staff_note = 'Went with another firm.' where id = pg_temp.lead(10);
update public.leads set staff_note = 'Sends the papers on Friday.' where id = pg_temp.lead(11);
select set_config('request.jwt.claims', '', false);

-- The same note changed afterwards in the SQL editor (no person): its last saver is unknown.
update public.leads set staff_note = 'Sends the papers on Monday.' where id = pg_temp.lead(11);

drop function pg_temp.person(integer);
drop function pg_temp.lead(integer);
