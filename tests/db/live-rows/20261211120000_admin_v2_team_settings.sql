-- Rows like the live database has just before the Stage 5 migration
-- (20261211120000_admin_v2_team_settings.sql) is pushed, on top of the earlier rows files
-- (whose rows stay as they are, so their own checks still hold): the firm's one owner
-- (Front Desk) accepted the invitation, signs in, and has an authenticator; the newest log
-- row is a view of the leads list. Stand-in data: no real person.
-- Used by tests/db/harness.ts openDbInSteps() and, on the Supabase image, by
-- tests/db/live-rows/apply.mjs. Checked by tests/db/live-rows.test.ts.

-- Fixed stand-in ids, built here so the files hold no id-shaped literals
-- (tests/db/live-rows.test.ts builds the same ones).
create function pg_temp.person(n integer) returns uuid language sql immutable
  as $$ select ('5a000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.factor(n integer) returns uuid language sql immutable
  as $$ select ('fa000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

update auth.users
   set email_confirmed_at = '2026-12-09 14:55:00+00', last_sign_in_at = '2026-12-11 13:00:00+00'
 where id = pg_temp.person(1);

-- The owner's authenticator (Supabase Auth's own row; the Stage 2 trigger logs it).
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (pg_temp.factor(1), pg_temp.person(1), 'Front desk phone', 'totp', 'verified',
        '2026-12-09 15:00:00+00', '2026-12-09 15:00:00+00');

-- The newest work before the push: the owner looked at the leads list.
insert into public.audit_log (user_id, action, detail)
values (pg_temp.person(1), 'view_list', '{"page": 1, "rows": 12, "status": null}');

drop function pg_temp.person(integer);
drop function pg_temp.factor(integer);
