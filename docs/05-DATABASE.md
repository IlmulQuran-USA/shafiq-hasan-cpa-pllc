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
| `staff_note` | text | written by staff in the admin, ≤ 2000 (`leads_staff_note_length`) |

Constraint `leads_contact_present`: a row needs an email or a phone. Indexes: `created_at desc`, and `(status, created_at desc, id desc)` for the admin's filtered list (it replaced the single `status` index).

### `public.staff` — who may use the admin

`user_id` (uuid, primary key, references `auth.users`, cascade delete), `full_name`, `created_at`.

### `public.audit_log` — who saw or changed what

`id` (identity), `at`, `user_id` (the staff member; null for a change made outside the admin, for example in the SQL editor), `action`, `lead_id`, `detail` (jsonb: the filter and row count of a list or export, the old and new status of a change; never a note's text or a lead's contents).

`action` is one of `view_list`, `view_lead`, `export`, `view_audit`, `status_changed`, `note_changed`, `deleted`.

Indexes (migration `20261209084355_admin_access.sql`): `leads (status, created_at desc, id desc)` for the filtered list, `audit_log (at desc, id desc)` and `audit_log (lead_id, at desc)`.

## Access rules

Migrations: `20261207123859_init_leads.sql` (applied, never edited) and `20261209084355_admin_access.sql` (Phase 5). RLS is on for all three tables.

**The API roles hold almost nothing.** `anon`, `authenticated` and `service_role` have no right on `leads` or `audit_log`, except: `service_role` may **insert** a lead (the forms' `submitLead`, nothing else), and `authenticated` may read its own `staff` row. New tables and sequences in `public` get no rights for them by default either. New functions are different: Postgres gives every new function `EXECUTE` to everyone, and a per-schema default cannot take that away, so every migration revokes it for each new function, and `tests/db/access.test.ts` lists exactly which functions the API roles can run (a new one fails the test).

**Staff read and change leads only through six functions**, each `security definer` with an empty `search_path`, owned by `lead_admin` (a role that cannot log in and does not bypass RLS; it holds `select` on `leads`, `update` on `status` and `staff_note` only, `select` on `staff`, `select, insert` on `audit_log`):

| Function | Does | Logs |
|---|---|---|
| `admin_list_leads(status, page)` | 25 rows a page, list columns only, with the total | `view_list` |
| `admin_get_lead(id)` | the lead and its newest 100 history rows, as one JSON value (null if there is no such lead) | `view_lead` |
| `admin_update_lead(id, status, note)` | changes status and note | by the trigger |
| `admin_export_leads(status)` | every row of the filter | `export` (with the count) |
| `admin_audit(page)` | the log, 50 rows a page, with staff names | `view_audit` |
| `is_staff_mfa()` | the gate below | — |

Each one first checks `is_staff_mfa()` and raises error 42501 if it is false. The log row is written in the same transaction as the read: if the row cannot be written, no data comes back. A trigger on `leads` (`private.log_lead_change()`, owned by `postgres`) logs every update and delete, from any path, with the signed-in user's id. Staff cannot insert, update or delete log rows themselves.

**`public.is_staff_mfa()`** is true only when all of these hold:
1. the token's `aal` is `aal2` (password and authenticator code);
2. the user has a row in `staff`;
3. the token's session still exists in `auth.sessions` (signing out cuts access at once) and has not passed its `not_after`;
4. that session was created less than 8 hours ago (owner decision D5; the website checks the same limit).

What follows from this:

1. **The public can read and write nothing.** Lead rows are inserted only by the server action, with `SUPABASE_SECRET_KEY`. The browser key cannot touch `leads`.
2. **No lead is read without MFA, and no read without a log row.** Without `aal2` every function refuses; there is no other way to read.
3. **No change beyond status and note.** Even a bug in a function cannot change an email, a message or a date: `lead_admin` has no right to.
4. **Leads cannot be deleted from the admin.** Old leads are removed by a scheduled server job, after the retention period the firm chooses (open item).

**Tests.** `tests/db/access.test.ts` runs every rule as each role (signed out, aal1, not staff, signed out after a session, expired session, a session older than 8 hours, staff with MFA): locally on PGlite with a small copy of Supabase's roles (`tests/db/supabase-shim.sql`), and in CI on the real Supabase image, together with Supabase's advisors and a check that a failing migration leaves nothing behind.

## Supabase project settings

Exact dashboard steps: `08-SETUP.md` → "Admin: Supabase settings".

- Authentication: public sign-up **off**; anonymous sign-ins **off**; TOTP MFA **on**; minimum password 12 characters; staff are added by invitation only; CAPTCHA with the admin's Turnstile widget.
- After inviting a staff member, add their row to `public.staff` from the SQL editor.
- A lost phone: `docs/runbooks/lost-phone.md`.
- Free plan to start. Move to Pro on launch day (no pausing, daily backups).

## Changing the schema

1. `npx supabase migration new <name>` and write the SQL in the new file.
2. Prove it in CI first (the database job runs it on the real Supabase image with every test in `tests/db/`).
3. The owner runs `npx supabase db push --remote --dry-run` (it must list only the new file), then `npx supabase db push --remote`. The CLI targets the local database unless `--remote` is given.
4. `npx supabase gen types --lang=typescript --remote > src/lib/supabase/database.types.ts`.
5. Never edit a migration that has been applied. Every new table gets RLS in the same migration, and never a policy for `anon`. Every new function: revoke `execute` from `public`, `anon` and `service_role` in the same migration, and add it to the list in `tests/db/access.test.ts`.
