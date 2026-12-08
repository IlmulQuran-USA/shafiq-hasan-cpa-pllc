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
| `staff_note` | text | written by staff in the admin |

Constraint `leads_contact_present`: a row needs an email or a phone. Indexes: `created_at desc`, `status`.

### `public.staff` — who may use the admin

`user_id` (uuid, primary key, references `auth.users`, cascade delete), `full_name`, `created_at`.

### `public.audit_log` — who saw or changed what

`id` (identity), `at`, `user_id`, `action` (text), `lead_id`.

## Access rules (RLS)

RLS is on for all three tables, and all rights are revoked from `anon`.

`public.is_staff_mfa()` returns true only when the signed-in user has a row in `staff` **and** the session's `aal` claim is `aal2` (the second factor was passed). It is `security definer` with an empty `search_path`.

| Table | Who | Can |
|---|---|---|
| `leads` | staff with MFA | select, update |
| `staff` | a signed-in user | select their own row |
| `audit_log` | staff with MFA | select; insert rows where `user_id` is their own id |
| any | `anon` (the public) | nothing |
| any | anyone | no delete policy exists |

What follows from this:

1. **The public can read and write nothing.** Lead rows are inserted only by the server action, with `SUPABASE_SECRET_KEY`. The browser key cannot touch `leads`.
2. **No lead is readable without MFA.** Without `aal2` every policy returns false.
3. **Leads cannot be deleted from the admin.** Old leads are removed by a scheduled server job, after the retention period the firm chooses (open item).

## Supabase project settings

- Authentication: public sign-up **off**; TOTP MFA **on**; staff are added by invitation only.
- After inviting a staff member, add their row to `public.staff` from the SQL editor.
- Free plan to start. Move to Pro on launch day (no pausing, daily backups).

## Changing the schema

1. `npx supabase migration new <name>` and write the SQL in the new file.
2. `npx supabase db push`.
3. `npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts`.
4. Never edit a migration that has been applied. Every new table gets RLS in the same migration, and never a policy for `anon`.
