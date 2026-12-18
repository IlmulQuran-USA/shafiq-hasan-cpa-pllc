# 05 · Database

Supabase (Postgres). The schema is in `docs/database/init_leads.sql`; it becomes the first file in `supabase/migrations/` (see `08-SETUP.md`, step 9). It was tested in a local Postgres (PGlite) with simulated auth sessions, and every access check passed.

The database holds form messages only. No client documents, no tax data, no SSN.

## Tables

### `public.leads` — one row per form submission

| Column | Type | Rule |
|---|---|---|
| `id` | uuid | primary key, generated |
| `created_at` | timestamptz | default `now()` |
| `form` | text | `contact`, `home` or `callback` |
| `first_name` | text | required, ≤ 100. The Home and call-back forms have one Name field, stored here |
| `last_name` | text | ≤ 100 |
| `company` | text | ≤ 150 |
| `email` | text | ≤ 200 |
| `phone` | text | ≤ 50 |
| `preferred_contact` | text | Phone, Email or Zoom |
| `industry` | text | |
| `service` | text | |
| `best_time` | text | call-back form |
| `heard_from` | text | |
| `wants_updates` | boolean | default false (the "tax deadline reminders" checkbox) |
| `message` | text | ≤ 5000 |
| `status` | `lead_status` | `new` (default), `contacted`, `booked`, `closed`, `spam` |
| `assigned_to` | uuid | admin v2 Stage 3: the person the lead is given to (references `people`), or null |
| `follow_up_on` | date | the follow-up day (Central time), from today to two years ahead in the admin |
| `outcome` | `lead_outcome` | how a closed lead ended: `client`, `not_fit`, `no_reply`; `not_recorded` for a lead closed before v2 or closed outside the new screens |
| `closed_at` | timestamptz | set by a trigger when the lead is closed, cleared when it is reopened |
| `email_norm`, `phone_digits` | text, generated | the email lower-cased and trimmed; the last 10 digits of the phone (when it has 7 or more). For search and "contacted us before" |

The single note of the Phase 5 admin (`staff_note`) was **retired in Stage 8** (`20261213050332_admin_v2_contract.sql`). Stage 3 had carried each one into the lead's timeline as a `carried_over` note with the same text; the contract migration checks that for every lead before it drops the column, and stops (changing nothing) if one is missing. The owner's export keeps its `staff_note` column, filled from that note, so the file is the same as before.

Constraint `leads_contact_present`: a row needs an email or a phone. Indexes: `created_at desc`, and `(status, created_at desc, id desc)` for the admin's filtered list (it replaced the single `status` index); Stage 3 adds `assigned_to`, `follow_up_on`, `email_norm` and `phone_digits`.

Constraint `leads_closed_outcome` (Stage 3, validated): a closed lead has an outcome. A `BEFORE INSERT OR UPDATE` trigger (`private.keep_lead_state`) keeps it true from every path: closing sets `closed_at` and, when no outcome came with it, `not_recorded`; any other status clears both.

### `public.lead_notes` — the notes and contact log of a lead (admin v2 Stage 3)

`id` (identity), `lead_id` (cascade delete), `at`, `author_id` (references `people`; null when unknown), `kind` (`note`, `no_answer`, `voicemail`, `emailed`, `spoke`, `carried_over`), `body` (a note 1 to 2,000 characters; a contact's optional note up to 500), and the chain columns `chain_seq`, `prev_hash`, `hash`.

**Add-only and chained**, like the log: triggers refuse every `update` and `truncate`, for every role; a `delete` is refused while the lead exists. When a lead is deleted its notes go with it, and each leaves a tombstone in `private.lead_note_gone` (its place and hashes only, no text), so the chain still checks. `private.notes_chain_status()` checks it; "Check the record" runs it together with the log's. Adding a note writes a log row (`note_added`, or `contact_logged` for a contact) with the note's id, never its text. Staff add notes only as themselves (a policy on `author_id`).

The single staff note of each lead was copied in as its first entry (`carried_over`), with the author and time of the newest `note_changed` log row for that lead, or "author unknown".

### `public.staff` — who may use the admin

`user_id` (uuid, primary key, references `auth.users`, cascade delete, and `people`), `full_name`, `created_at`, `role` (`owner` or `staff`, default `staff`; admin v2), `added_by`.

At least one owner always remains: a trigger (`private.keep_an_owner`) locks the owner rows and refuses a change or delete that would leave none, from any path, the SQL editor included. `truncate staff` is refused. Adding, removing or changing the role of a member is logged by a trigger (`member_added`, `member_removed`, `role_changed`).

### `public.people` — everyone who was ever a member (admin v2)

`user_id` (primary key, references `auth.users` **on delete restrict**), `full_name`, `email_at_invite`, `first_added_at`. Never deleted, so a person who leaves keeps their name in every lead's history and in the log. A trigger adds the row when a `staff` row is added. Because of the restrict, the Auth account of anyone who was ever a member cannot be deleted; a member is removed by deleting their `staff` row (and ending their sessions). RLS is on; no API role has any right on it.

### `public.firm_settings` — the firm's sign-in rule and retention rule (admin v2 Stage 5; after v2 P4)

One row only (`id` is always true; inserting a second row, deleting or truncating is refused). `mfa_policy` is `required` (the default) or `optional`; `updated_at`, `updated_by`. A trigger logs every change as `mfa_policy_changed {from, to}`, from any path. Only an owner with a fresh code changes it, through `settings_set_mfa_policy` (C10).

After v2 (P4, migration `20261215111104_after_v2_retention.sql`): `retention_months` (null = off, the default; or 12, 24 or 36) and `retention_changed_on` (the Central date of the last change). Only an owner with a fresh code changes them, through `settings_set_retention`; the same trigger logs `retention_changed {from, to}` (months, null for off). See "The retention rule" below.

### `public.audit_log` — who saw or changed what

`id` (identity), `at`, `user_id` (the staff member; null for a change made outside the admin, for example in the SQL editor), `action`, `lead_id`, `detail` (jsonb: the filter and row count of a list or export, the old and new status of a change; never a note's text or a lead's contents).

`action` is one of `view_list`, `view_lead`, `export`, `view_audit`, `status_changed`, `note_changed` (Phase 5's single note; no longer written since Stage 3), `deleted`, and since admin v2 Stage 2 the C1 list in `docs/admin-v2-plan.md` (among them `view_activity`, `member_added`, `member_removed`, `role_changed`, `mfa_enrolled`, `mfa_removed`, `password_changed`), since Stage 4 `audit_downloaded` (the owner downloaded the Audit log as a file; an export of leads stays `export`), and since Stage 5 `view_team`, `member_invited`, `member_restored`, `mfa_reset`, `mfa_policy_changed`, `sign_in_blocked` and `sign_in_unblocked`. After v2 adds `template_added`, `template_changed`, `template_removed` (P2) and `retention_changed` (P4).

**Add-only (admin v2).** Triggers refuse every `update`, `delete` and `truncate` on `audit_log`, for every role, `postgres` included. A correction is a new row.

**Chained (admin v2, L1).** Each row carries `chain_seq`, `prev_hash` and `hash` = SHA-256 of the previous row's hash and the row's own fields (`private.audit_row_hash`). A `BEFORE INSERT` trigger sets them (a writer cannot choose them); the newest hash is kept in `private.log_chain`, whose row lock gives each new row its place in turn. `private.audit_chain_status()` recomputes the whole chain and reports the first row that no longer matches; the owner runs it from the Audit log page ("Check the record"). It reads every row, so it is not run on every page view.

Indexes (migration `20261209084355_admin_access.sql`): `leads (status, created_at desc, id desc)` for the filtered list, `audit_log (at desc, id desc)` and `audit_log (lead_id, at desc)`. Admin v2 adds `audit_log (user_id, at desc, id desc)` (My activity, the person filter) and a unique index on `chain_seq`.

## Access rules

Migrations: `20261207123859_init_leads.sql` (applied, never edited), `20261209084355_admin_access.sql` (Phase 5), `20261210113453_admin_v2_roles_log.sql` (admin v2 Stage 2: roles, people, the add-only chained log) `20261210193035_admin_v2_leads.sql` (Stage 3: person, follow-up, outcome, notes timeline, search) `20261211100512_admin_v2_delete_export.sql` (Stage 4: the owner's delete, export and Audit log file, with a reason and a fresh code) `20261211120000_admin_v2_team_settings.sql` (Stage 5: the team, the firm's sign-in rule, `firm_admin`), `20261211164739_admin_v2_visits.sql` (Stage 6: the visit counter, `visit_counter`), `20261211205529_admin_v2_dashboard.sql` (Stage 7: the Dashboard's read), `20261213050319_admin_v2_daily_job.sql` (Stage 8: the daily job, `daily_job`, and the fingerprint lookup) and `20261213050332_admin_v2_contract.sql` (Stage 8: the Phase 5 functions and the single note dropped). RLS is on for every table.

**The API roles hold almost nothing.** `anon`, `authenticated` and `service_role` have no right on `leads` or `audit_log`, except: `service_role` may **insert** a lead (the forms' `submitLead`, nothing else), and `authenticated` may read its own `staff` row. New tables and sequences in `public` get no rights for them by default either. New functions are different: Postgres gives every new function `EXECUTE` to everyone, and a per-schema default cannot take that away, so every migration revokes it for each new function, and `tests/db/access.test.ts` lists exactly which functions the API roles can run (a new one fails the test).

**Staff read and change leads only through these functions**, each `security definer` with an empty `search_path`, owned by `lead_admin` (a role that cannot log in and does not bypass RLS; it holds `select` on `leads`, `update` on `status`, `assigned_to`, `follow_up_on` and `outcome` only, `select, insert` on `lead_notes`, `select` on `staff` and `people`, `select, insert` on `audit_log`, `delete` on `leads` (Stage 4; a policy lets the delete through only for an owner with MFA, so for anyone else it removes nothing), and `execute` on `is_owner_mfa()`, `private.audit_chain_status()` and Stage 4's `private.require_owner_fresh_code()`):

| Function | Does | Logs |
|---|---|---|
| `admin_leads(search, status, form, service, person, unassigned, from, to, view, sort, dir, page, size)` | Stage 3: one page (10, 20 or 30 rows) with the total, the firm's today, the members and the services; each row says whether it is due and whether an earlier request shares its email or phone. Admin v3 C (`20261217161123_leads_status_counts.sql`) adds `by_status`: for each status, the leads that match the other filters with no status, so each status pill shows its count (one call, so still one log row) | `view_list` (the filters; `search: true`, never the text) |
| `admin_lead(id)` | Stage 3: the lead, its notes, the newest 200 history rows, up to 20 other requests with the same email or phone, the members | `view_lead` |
| `admin_assign(ids, person)` · `admin_set_status(ids, status, outcome)` · `admin_set_follow_up(id, date)` · `admin_log_contact(id, kind, note)` · `admin_add_note(id, body)` · `admin_bulk(ids, status, outcome, person, unassign)` | Stage 3: one change each; several leads (1 to 30) change all together or not at all. Closing needs `client`, `not_fit` or `no_reply`. The first contact moves a New lead to Contacted | by the triggers; `admin_bulk` adds `bulk_changed` |
| `admin_delete_leads(ids, reason)` | Stage 4, owners with a fresh code: deletes 1 to 30 leads (all or none) and their notes; a reason of 10 to 300 characters | `deleted`, one row per lead, by the trigger: the form, the received date, the reason, the number of notes; never a name or contact detail |
| `admin_export(reason, search, status, form, service, person, unassigned, from, to, view)` | Stage 4, owners with a fresh code: every lead the list shows for these filters (all pages), as one JSON value (so the Data API's 1,000-row cap cannot cut it short); each row's `staff_note` is the lead's carried-over note (Stage 8) | `export` (view, filters, `search: true` never the text, rows, reason) |
| `admin_audit_export(person, action, lead, from, to)` | Stage 4, owners with a fresh code: the log's rows for the filters, newest first, up to 20,000, with the total and the people's names | `audit_downloaded` (the filters, rows), after the read |
| `admin_audit_log(page, person, action, lead, from, to, check)` | owners only: the log with filters (dates in Central time), the people list, and the check of both chains (the log and, since Stage 3, the notes) when `check` is true | `view_audit` (with the filters) |
| `admin_chain_entry(entry, note)` | Stage 8, owners only: the stored fingerprint of one log entry and/or one note by number (a deleted lead's note keeps its place), to compare with a Monday record email; null for a number not in the chain; never an entry's content | `view_audit {fingerprint: {entry, note}}` |
| `admin_visits(from, to)` | Stage 6: the visit counts of a range (at most 400 days), owner and staff; since Admin v3 also `countries` (each country's views, entries, people and leads, largest first) | `view_visitors` |
| `admin_dashboard(…)` | Stage 7: the Dashboard's numbers in one read; the per-person table for owners only. Admin v3 (`…_dashboard_v3.sql`) only adds keys: `range_cards`, `before`, `status_days`, `contacts`, `countries`, `sources_days`, `pages`, `grid` (weekday × 3-hour block, Central), `follow_ups` (next 7 days), `people_status` (owners only) | `view_dashboard` |
| `admin_my_activity(page)` | the caller's own rows only, 50 a page | `view_activity` |
| `is_staff_mfa()` | the gate below | — |

`public.is_owner_mfa()` is `is_staff_mfa()` and the role `owner`; only `lead_admin` may run it. Triggers on Supabase Auth's `auth.mfa_factors` and `auth.users` log `mfa_enrolled`, `mfa_removed` and `password_changed` for the firm's people (if the Supabase image allows them; see the Stage 2 pull request).

Each one first checks `is_staff_mfa()` and raises error 42501 if it is false. The log row is written in the same transaction as the read: if the row cannot be written, no data comes back. A trigger on `leads` (`private.log_lead_change()`, owned by `postgres`) logs every update and delete, from any path, with the signed-in user's id. Staff cannot insert, update or delete log rows themselves.

**`public.is_staff_mfa()`** is true only when all of these hold (Stage 5 wrote the firm's rule into it, `docs/admin-v2-plan.md` E1):
1. the token's `aal` is `aal2` (password and authenticator code), **or**, only while `firm_settings.mfa_policy` is `optional`: the token is `aal1`, the person's role is `staff` (never an owner) and they have no verified authenticator in `auth.mfa_factors` (an unverified one counts as none);
2. the user has a row in `staff`;
3. the token's session still exists in `auth.sessions` (signing out cuts access at once) and has not passed its `not_after`;
4. that session was created less than 8 hours ago (owner decision D5; the website checks the same limit).

The rule is read on every call: a switch back to `required`, or an authenticator set up, counts from the next request. For an owner at `aal2` the answer is the same as before Stage 5 (`tests/db/live-rows.test.ts`). `is_owner_mfa()` still needs `aal2`.

**The team (Stage 5).** These functions are owned by a second role, `firm_admin` (cannot log in, does not bypass RLS, holds no right on `leads` or `lead_notes`; `lead_admin` holds none on the team). Each needs an owner with MFA and a fresh code (L2), and writes its log row in the same transaction:

| Function | Does | Logs |
|---|---|---|
| `admin_me()` | `{allowed, role, name, has_factor, policy}` for the app's access check (E2) | — |
| `team_list()` | every person ever on the team: name, email, role, last sign-in, accepted, blocked, authenticator, removed | `view_team` |
| `team_begin_invite(email, name, role)` | refuses a current member (`AD010`); an address that ever was a member answers `restore` (one account per person); otherwise logs the invitation before the email is sent | `member_invited` |
| `team_add_member(user, email, name, role)` | after Supabase Auth created the account: the `people` and `staff` rows | `member_added` (trigger) |
| `team_set_role(user, role)` | the last-owner rule of Stage 2 applies | `role_changed` (trigger) |
| `team_remove(user, reason)` | deletes the `staff` row and every session of the person together (access ends at once); never oneself (`AD011`); called again for a removed person whose block failed, it only ends any session again (the block's result is logged by `team_log_sign_in`) | `member_removed` with the reason (trigger) |
| `team_withdraw_invite(user)` | the same for an invitation nobody accepted (`AD012` once accepted) | `member_removed {withdrawn}` |
| `team_resend_invite(user)` | returns the address for a new invitation email (not yet accepted only) | `member_invited {resend}` |
| `team_restore(user, role)` | a former person back with the same account; for a current member, only the unblock is retried | `member_restored` (trigger) |
| `team_log_sign_in(user, blocked, ok, code)` | Supabase Auth's answer to the block or unblock (a short code, never a message) | `sign_in_blocked` / `sign_in_unblocked` |
| `team_reset_mfa(user)` | removes the person's authenticators and sessions; refused for oneself and when it would leave no owner with an authenticator (`23514`) | `mfa_reset` (and `mfa_removed` per authenticator, by the Auth trigger) |
| `settings_set_mfa_policy(policy, acknowledged)` | refused unless the warning was ticked (`AD013`) | `mfa_policy_changed` (trigger) |

The few reads and deletes in Supabase Auth's tables (sessions, authenticators, the email, last sign-in, the ban state) are small `postgres`-owned functions in `private`, each checking the owner itself; only `firm_admin` may run them, and no role is granted any right on the `auth` schema. The migration first checks that `postgres` holds the rights these functions need there; if one is missing, the push stops with a message that names it and nothing is changed.

Error codes the app shows in words: `AD001` a new code is needed, `42501` refused, `22023` invalid, `P0002` no longer on the list, `23514` the last owner, `40P01`/`40001` two owners at the same moment (try again), `AD010` already a member, `AD011` oneself, `AD012` already accepted, `AD013` the warning not ticked.

What follows from this:

1. **The public can read and write nothing.** Lead rows are inserted only by the server action, with `SUPABASE_SECRET_KEY`. The browser key cannot touch `leads`.
2. **No lead is read without MFA, and no read without a log row.** Without `aal2` every function refuses; there is no other way to read.
3. **No change beyond status, person, follow-up date and outcome**, and notes that can only be added. Even a bug in a function cannot change an email, a message or a date: `lead_admin` has no right to.
4. **Only an owner deletes, one to 30 leads at a time, with a reason and a fresh code** (Stage 4). Staff cannot delete, through any path. Every delete, from any path, leaves a `deleted` row that says which lead it was (form, received date), who, when and why (a delete outside the admin has no reason and no person). The one other path is the firm's retention rule (after v2, P4): while an owner has turned it on, the daily job deletes leads older than the period, at most 200 a day, through one function; its `deleted` rows have no person and the reason `retention`. Off by default.

**A fresh code (Stage 4, L2).** `private.fresh_code()` is true when the signed token's `amr` list has a `totp` check from the last 5 minutes (and not more than a minute ahead of the database's clock). Supabase Auth writes that time at each code check, the sign-in's and the owner's new one in the export or delete dialog, and keeps it through a token refresh. `private.require_owner_fresh_code()` raises 42501 for anyone but an owner with MFA and **AD001** when the code is older; the app then asks for a new code.

**Supabase Auth's own writes.** `tests/db/auth-role.test.ts` adds and removes an authenticator, changes a password and deletes an account as `supabase_auth_admin`, the role Supabase Auth writes with (it owns the auth tables and has nothing in `public` or `private`), and checks what the Auth triggers log.

**Tests in two states (Stage 8).** With `DB_STAGE=before-contract` the harness (`tests/db/harness.ts`) builds the database without the contract migration: the tests of the dropped functions run there unchanged, and `tests/db/contract.test.ts` runs the contract itself on rows like the live database (both cases: every single note in its timeline, and one missing). Without it, every migration: the dropped functions' tests are skipped and the contract's after-checks run. CI's database job runs both states on the Supabase image.

**Tests.** `tests/db/access.test.ts` runs every rule as each role (signed out, aal1, not staff, signed out after a session, expired session, a session older than 8 hours, staff with MFA): locally on PGlite with a small copy of Supabase's roles (`tests/db/supabase-shim.sql`), and in CI on the real Supabase image, together with Supabase's advisors and a check that a failing migration leaves nothing behind.

**The Phase 5 functions are gone (Stage 8).** `admin_list_leads`, `admin_get_lead`, `admin_update_lead`, `admin_whoami`, `admin_audit` and `admin_export_leads` were kept only for the app that was live while a later stage was pushed; the contract migration dropped them, with nothing else (replaced by `admin_leads`, `admin_lead`, `admin_set_status` and `admin_add_note`, `admin_me`, `admin_audit_log`, `admin_export`).

## Visits and the daily job (Stages 6 and 8)

**The visit counter** (`docs/admin-v2-plan.md` G): `public.visits_daily` (day, page, source, views, entries) and `public.visit_days` (day, people) hold counts only. `private.visit_token` keeps the SHA-256 of the server's `VISIT_TOKEN`; `private.visit_salt` (the day's random salt) and `private.visitors_today` (the day's salted codes) hold one day only. `public.record_visit(token, path, source, entry, visitor)` is the only writer: owned by `visit_counter` (cannot log in, rights on those five tables only), callable by `anon` (the `/v` route, with the publishable key) and refused (42501) without the token.

**By country** (Admin v3, `20261217064903_visits_by_country.sql`, `docs/admin-v3-plan.md`): `public.visits_country_daily` (day, country, views, entries, people, leads; key day + country) holds counts only; `country` is a code from `private.visit_countries()` (the 249 ISO 3166-1 alpha-2 codes) or `ZZ` (unknown), checked by the table itself. Same rights as `visits_daily`: `visit_counter` writes, `lead_admin` reads under `is_staff_mfa()`, no API role has any right on it. `record_visit` has a sixth parameter, `country` (default null, so the five-parameter call still works; exactly one `record_visit` exists): +1 view, +1 entry for a first page, +1 person when the day's visitor code was new. `public.record_lead_country(token, country)` (`visit_counter`, `anon`, the same token) adds one lead to the day's row for a stored lead, called by the lead form's action while the counter is on. No visitor code, address or lead is kept with a country.

**The daily job** (Stage 8, `docs/runbooks/daily-job.md`), called once a day by Vercel Cron through `/cron/daily`:

| Object | What it is |
|---|---|
| `private.job_token` | one row: the SHA-256 of Vercel's `CRON_SECRET` (the token is never stored). Empty until the owner stores it |
| `private.chain_email_sent` | one row per Monday whose record email Resend accepted (the day and the time, nothing else) |
| `public.run_daily_job(token)` | refused (42501) without the token. Deletes the visitor codes and salts of every day before today (Central time); on a Monday without a "sent" row, answers with the newest entry number and fingerprint of both chains (`private.chain_heads()`) |
| `public.daily_job_email_sent(token, day)` | marks today (only today) once the email went out; a second mark changes nothing |
| `public.daily_job_lead_numbers(token, new_before)` | after v2 (P1). Refused (42501) without the token. On a Monday (Central) whose email has not gone out, the counts for "Leads last week": received last week (spam not counted), of those still New, New before the app's office-time cutoff, follow-ups overdue, no person. Null on other days. Counts and two dates only; the cutoff must be within the last 61 days and not in the future (22023). The counting function `private.weekly_lead_numbers` is postgres-owned; `daily_job` may only run it |
| `private.daily_job_for(day)` | the work for a given day (the tests run it for a fixed Monday) |
| role `daily_job` | owns those functions; cannot log in, does not bypass RLS; rights on `job_token`, `chain_email_sent`, `visit_salt`, `visitors_today` only, and `execute` on `private.chain_heads()` and (after v2, P1) on `private.weekly_lead_numbers()`, which only counts leads |

**Note templates** (after v2, `docs/admin-v2-plan.md` P2; migration `20261213233606_after_v2_note_templates.sql`):

| Object | What it is |
|---|---|
| `public.note_templates` | id, seq (the order added), title (1 to 60 characters, one line), body (1 to 500), created_at, updated_at. RLS on; no right for anon, authenticated or service_role. Starts empty; at most 20. No other table refers to it: a note keeps no link to a template |
| `public.settings_note_templates()` | every member the firm's sign-in rule lets in (`is_staff_mfa`): the list as `[{id, title, body}]`, in the order added. Not logged |
| `public.settings_add_template(title, body)` | the owner at aal2 (`is_owner_mfa`; no fresh code). Line endings as \n, blank ends removed; 22023 for a wrong title or text; AD014 when there are 20. Logs `template_added` with `{template: id}` |
| `public.settings_change_template(id, title, body)` | the same checks; P0002 for an unknown id; the same title and text again changes and logs nothing. Logs `template_changed` with `{template: id}` |
| `public.settings_remove_template(id)` | the owner at aal2; P0002 for an unknown id. Logs `template_removed` with `{template: id}` |

All four are owned by `firm_admin` (security definer); RLS on the table still applies inside them (members read, the owner at aal2 writes).

**The assignment email** (after v2, `docs/admin-v2-plan.md` P3; migration `20261214003214_after_v2_assignment_email.sql`). The app calls these two in place of `admin_assign` and `admin_bulk`, which stay unchanged:

| Object | What it is |
|---|---|
| `public.admin_assign_notify(ids, person)` | `admin_assign` (same checks, lock, log rows and count), answering `{n, notice}` |
| `public.admin_bulk_notify(ids, status, outcome, person, unassign)` | `admin_bulk`, answering `{n, notice}` |
| `private.assign_notice(person, count, lead)` | postgres-owned (it reads `auth.users`), only `lead_admin` may run it; checks the caller itself. A notice `{email, by, count, lead}` only when leads were newly given to another current member, at most one per person in 10 minutes; otherwise null. `lead` only for one lead |
| `private.assign_email_sent` | one row per person: when the last notice was given (person, sent_at). No right for any API role |

The notice goes only to the server (the Server Action sends the email through Resend); it never reaches the browser.

**The retention rule** (after v2, `docs/admin-v2-plan.md` P4; migration `20261215111104_after_v2_retention.sql`). Off until an owner turns it on in Settings. While it is on, the daily job deletes every lead received (Central date) more than the chosen number of months ago, whatever its status, oldest first, at most 200 a day, never on the day the rule was turned on or changed:

| Object | What it is |
|---|---|
| `public.firm_settings.retention_months`, `.retention_changed_on` | the rule (null = off; 12, 24 or 36) and the Central date of its last change |
| `private.retention_run` | one row per Central day on which the rule ran (day, deleted, run_at). RLS on; no right for any API role. A second run the same day deletes nothing |
| `private.retention_cutoff(day, months)` | 00:00 Central on `day - months`: a lead received before it is deleted on `day` |
| `private.retention_ahead(from_day, days)` | postgres-owned, a count only: how many the runs of those days would delete under today's setting (the cap, the day-of-change rule) |
| `private.retention_preview(day)` | postgres-owned, counts only: `{months, changed_on, next_day, next_run, oldest_received}`. Only `firm_admin` may run it |
| `private.retention_run_for(day)` | postgres-owned, security definer. Deletes the day's leads with `app.delete_reason = 'retention'`, so the usual lead trigger writes the `deleted` row (no person; form, received time, reason, number of notes); notes go by the cascade and keep their place in the notes' chain. Returns `{on, months, deleted, week}` (counts only). Only `daily_job` may run it. The day's 200 are chosen once, as an array, before the delete (`20261217181721_retention_cap_once.sql`): as an `IN (...)` subquery the planner could run it again per lead, and `FOR UPDATE` then let more than 200 through |
| `public.daily_job_retention(token)` | owned by `daily_job`, executable by `anon` only (the job's call). Refused (42501) without the token. Runs the rule for today (Central) |
| `public.settings_set_retention(months)` | owned by `firm_admin`. An owner with a fresh code (42501, AD001); 22023 for any value but null, 12, 24, 36; the same value again changes and logs nothing |
| `public.settings_retention()` | owned by `firm_admin`, for an owner at aal2: the preview for today. Not logged (it holds no client information) |

`daily_job` still has no right on `leads` or `lead_notes`, and `firm_admin` none on `leads`: each reaches them only through the one postgres-owned function it may run. Staff cannot run any of these. Every deletion still leaves its row in the add-only, chained Audit log, so "Check the record" passes after a run (`tests/db/retention.test.ts`).

**The Dashboard's past numbers fall** when the rule deletes: a deleted lead is no longer counted in any period. The Audit log's `deleted` rows still show how many went and when.

It reads the two chains' heads and writes nothing to the log, the notes or the chains. A visitor's daily code therefore lives at most until the next morning's run (by 9 am Central), or less if someone visits after midnight Central.

## Supabase project settings

Exact dashboard steps: `08-SETUP.md` → "Admin: Supabase settings".

- Authentication: public sign-up **off**; anonymous sign-ins **off**; TOTP MFA **on**; minimum password 12 characters; staff are added by invitation only; CAPTCHA with the admin's Turnstile widget.
- After inviting a staff member, add their row to `public.staff` from the SQL editor.
- A lost phone: `docs/runbooks/lost-phone.md`.
- Free plan to start. Move to Pro on launch day (no pausing, daily backups).

## Changing the schema

1. `npx supabase migration new <name>` and write the SQL in the new file.
2. Add `tests/db/live-rows/<the new file's name>.sql`: rows like the live database has just before this migration (stand-in data, written for the schema before it), and checks in `tests/db/live-rows.test.ts` that nothing is lost, nothing already written changes, and the live app's functions still answer. The tests apply the migrations in steps with those rows in between: on PGlite (`openDbInSteps` in `tests/db/harness.ts`), and in the database job on the real image with `supabase db push` (`tests/db/live-rows/apply.mjs`).
3. Prove it in CI first (the database job runs it on the real Supabase image with every test in `tests/db/`).
4. The owner runs `npx supabase db push --remote --dry-run` (it must list only the new file), then `npx supabase db push --remote`. The CLI targets the local database unless `--remote` is given.
5. `npx supabase gen types --lang=typescript --remote > src/lib/supabase/database.types.ts`.
6. Never edit a migration that has been applied. Every new table gets RLS in the same migration, and never a policy for `anon`. Every new function: revoke `execute` from `public`, `anon` and `service_role` in the same migration, and add it to the list in `tests/db/access.test.ts`.
