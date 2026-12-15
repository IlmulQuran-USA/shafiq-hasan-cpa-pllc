# Admin v2: plan (step 1, for approval)

Status: **approved by the owner on 2026-12-10**, with the answers and corrections in "Agreed on 2026-12-10" below. Where that section and the rest of the plan disagree, that section wins. The first run builds stages 0, 1, 2 and 3.
Branch: `admin-v2` (from `main` at `a7bc493`, after PR #12).
Written 2026-12-10 from: CLAUDE.md §0 and §2–§6, DESIGN.md, `docs/04-ARCHITECTURE.md` "Admin", `docs/05-DATABASE.md`, `docs/06-SECURITY.md`, `docs/runbooks/lost-phone.md`, both applied migrations, and the admin code and tests as they are on `main`.

Words used below:
- **Owner**: a person with the role `owner` in the admin (the super admin). The firm can have more than one.
- **Staff**: a person with the role `staff`.
- **Member**: either of them.
- **The log**: `public.audit_log`.

## Agreed on 2026-12-10

**Decisions:**
- N-D1 yes.
- N-D2 yes: commit the trimmed copy, never the original.
- N-D3, N-D4, N-D5, N-D6 yes.
- N-D7 yes, with the branch rule below.
- N-D8: the not-found page.
- N-D9, N-D10 yes.
- N-D11 yes, at the move to Pro.
- N-D13: the one staff account of today, with the name its staff row has now.

**Improvements, with the stage each is built in:**

| # | Answer | Built in |
|---|---|---|
| L1 tamper-evident chain | **Yes, changed.** The chain on the log in Stage 2; on the notes in Stage 3. The chain head is emailed **once a week, Monday morning Central time** (not daily), built in the last stage (8). The cost of one log write with the chain is measured and shown in the Stage 2 pull request: every page view writes a log row, so the chain must not slow the admin. | 2, 3, 8 |
| L2 fresh code before dangerous owner actions | Yes | 4 (export, delete), 5 (team, MFA policy) |
| L3 idle sign-out | Yes, **60 minutes**, the warning at 58 | 5 |
| L4 reason for export | Yes | 4 |
| L5 time to first contact | Yes | 7 |
| L6 follow-up from the contact buttons | Yes | 3 |
| L7 secret key out of the visitor counter | **The goal yes, the method no.** No new dependency and no direct database connection. Instead `record_visit` may be called with the **publishable key** and refuses unless the caller sends a token only the server knows. The token is the server's own environment variable; the database keeps only its hash, in a private table. A leaked token can only add visit counts, and it can be changed without touching anything else. | 6 |
| L8 unique visitors (daily-salted hash) | Yes | 6 |
| L9 firm holidays | Yes, the list **empty by default** | 7 |
| L10 audit log as CSV (owner) | Yes | 4 (with the other export and L2) |
| L11 "no authenticator" warning | Yes | 5 |

**Corrections:**
1. **The visitor beacon is not a POST** (Stage 6). Mobile networks put many visitors behind one address, and the firewall counts every POST per address. So page views could use up the limit and block a real visitor's form. The beacon is a `GET`, which the POST rule does not count. G2, G4 and G5 below are updated, including what replaces the `Origin` check.
2. **Stage 2, triggers on the `auth` schema:** if the Supabase image refuses them, use the fallback (C2), say so in the pull request, and go on.
3. **Until Stage 7, `/admin` goes to the Leads page**, and the side menu shows only the items that exist.
4. **The chain must not slow the admin.** The Stage 2 pull request shows what one log write costs with the chain.

**Branches and pull requests:**
- Stage 0 starts from `admin-v2`, so this plan reaches `main` with it.
- Each later stage's branch starts from the branch of the stage before it.
- Every pull request targets `main`. The owner merges them in order with merge commits (not squash).
- A stage is finished (every check green on its pull request) before the next begins. If a stage cannot be finished, the work stops there and is reported.

## Contents

- A. Checklist: every requirement and its stage
- B. Stages, migrations, time
- C. The database: every rule, and the test that proves it
- D. The secret key: where it is used and how it is guarded
- E. The MFA policy: the exact rule and its tests
- F. Who may do what
- G. The visitor counter
- H. Charts
- I. Screens at 375 and 1440
- J. Performance proof
- K. Today's data
- L. My improvements (each needs your yes or no)
- M. Risks
- N. Owner steps and the decisions I need from you
- O. Closing (Stage 8): what was built, what changed from the plan, what waits for launch

---

## A. Checklist

Every line is **in the plan**. The stage numbers refer to section B.

| # | Requirement | In the plan | Stage |
|---|---|---|---|
| R1 | Every action is written by the database, with the person and the time; it cannot be skipped | ✅ C1, C2 | 2 (then every stage) |
| R2 | Log entries and notes can only be added, never edited or deleted; a correction is a new entry | ✅ C3 | 2 (log), 3 (notes) |
| R3 | The owner's actions go into the same log, and staff see them in the history of the lead they concern | ✅ C1, C4 | 2, 3 |
| R4 | One account per person | ✅ C9 | 2, 5 |
| RO1 | Owner role: everything | ✅ F | 2 |
| RO2 | Staff see and work every lead; each view is logged | ✅ C4, F | 2, 3 |
| RO3 | Only the owner can export CSV | ✅ C7 | 4 |
| RO4 | Only the owner can delete leads | ✅ C6 | 4 |
| RO5 | Only the owner can manage the team | ✅ C8 | 5 |
| RO6 | Only the owner can change firm settings | ✅ C10 | 5 |
| RO7 | Only the owner can read the full audit log | ✅ C5 | 2 |
| RO8 | The last owner cannot be removed or made staff | ✅ C9 | 2 |
| 1.1 | Left side menu: Dashboard, Leads, Visitors, My activity, Audit log (owner), Team (owner), Settings | ✅ I | 2 (menu; each item turns on with its stage) |
| 1.2 | A drawer on phones | ✅ I | 2 |
| 1.3 | The firm's logo in the admin header instead of the name as text | ✅ I | 2 |
| 2.1 | Assign a lead to a person, or "I'll take it"; a change of person is logged; the earlier person's actions stay in the history | ✅ C4 | 3 |
| 2.2 | Contact log, one click each (called, no answer / left a voicemail / sent an email / spoke with them), optional short note | ✅ C4 | 3 |
| 2.3 | The first contact moves a New lead to Contacted | ✅ C4 | 3 |
| 2.4 | Notes: an add-only timeline with author and time; today's single staff note becomes its first entry | ✅ C3, K | 3 |
| 2.5 | Follow-up date, with "due today" and "overdue" | ✅ C4 | 3 |
| 2.6 | Closing asks for the outcome: became a client, not a fit, no reply | ✅ C4 | 3 |
| 2.7 | "Contacted us before" mark when the same email or phone is on another lead, with a link | ✅ C4 | 3 |
| 2.8 | Quick actions: call, email, copy the number | ✅ I | 3 |
| 2.9 | Table search: name, email, phone, company | ✅ C4 | 3 |
| 2.10 | Filters: status, form, service, person, date range | ✅ C4 | 3 |
| 2.11 | Sorting | ✅ C4 | 3 |
| 2.12 | 10, 20 or 30 rows a page | ✅ C4 | 3 |
| 2.13 | Ready-made views: My leads, Unassigned, Overdue, Booked this week | ✅ C4 | 3 |
| 2.14 | Change the status or the person of several leads at once, in one request | ✅ C4 | 3 |
| 2.15 | The history of a lead shows every action on it, by anyone | ✅ C4 | 3 |
| 3.1 | Delete: owner only, one lead or several | ✅ C6 | 4 |
| 3.2 | A confirm step and a typed reason | ✅ C6, I | 4 |
| 3.3 | The log keeps which lead (id, form, received date), who, when and why, with no personal data | ✅ C6 | 4 |
| 4.1 | Cards: New, Contacted, Booked, Closed (with the became-a-client count), Spam, total; each against the week before | ✅ C11, N | 7 |
| 4.2 | Needs attention: New for more than one business day (office hours from `content/site.json`, Central time) | ✅ C11 | 7 |
| 4.3 | Needs attention: overdue follow-ups, unassigned leads | ✅ C11 | 7 |
| 4.4 | Charts: leads over time, by form, by status, by service, by "how did you hear about us" | ✅ H | 7 |
| 4.5 | Charts: visitors per day, visitors to leads | ✅ H, G | 7 (after 6) |
| 4.6 | For the owner: per person, open leads and overdue follow-ups | ✅ C11 | 7 |
| 4.7 | The table of recent leads below | ✅ I | 7 |
| 4.8 | Staff see the same firm-wide dashboard, plus their own numbers | ✅ C11 | 7 |
| 5.1 | My activity: each person's own log entries | ✅ C5 | 2 |
| 6.1 | Team: invite by email (the existing invite email) | ✅ C8, D | 5 |
| 6.2 | Team: role | ✅ C8, C9 | 5 |
| 6.3 | Team: remove a person (ban the user, remove the staff row, never delete the user) | ✅ C8, D | 5 |
| 6.4 | Team: reset a person's authenticator | ✅ C8 | 5 |
| 6.5 | Team: each person's last sign-in | ✅ C8 | 5 |
| 6.6 | Team: every one of these actions is logged | ✅ C8, D | 5 |
| 7.1 | My account: change password | ✅ C10 | 5 |
| 7.2 | My account: authenticator on or off, when the policy allows (turning it off needs a current code) | ✅ C10, E | 5 |
| 7.3 | Firm (owner): MFA policy, default required for everyone | ✅ C10, E | 5 |
| 7.4 | A user who has an authenticator must always pass it; an owner always needs MFA | ✅ E | 5 |
| 7.5 | Changing the policy shows a warning (FTC Safeguards Rule) and is logged | ✅ C10, I | 5 |
| 8.1 | Visitors per day, most viewed pages, where they come from | ✅ G | 6 |
| 8.2 | No third-party script, no cookie or browser storage, no IP stored, no cookie banner needed | ✅ G | 6 |
| 8.3 | Compare my own counter with Google Analytics and recommend one | ✅ G | — (this plan) |
| 9.1 | Footer logo: the white logo instead of the firm name as text | ✅ J, I | 1 |
| 9.2 | Find the file, check its size and weight | ✅ J (done below) | 1 |
| X1 | Later items listed in `docs/10-OPEN-ITEMS.md`: email on assignment, summary email, note templates, automatic deletion after retention, staff export | ✅ | 1 |
| X2 | Speed: no public page slower or less static; no admin code or style on a public page; Lighthouse budget, public CSP and existing tests unchanged | ✅ J, M (see the note on changed tests in C12) | every stage |

---

## B. Stages

Each stage is its own pull request into `main`, from its own branch (`admin-v2-0-test-bed`, `admin-v2-1-footer-logo`, `admin-v2-2-roles-log`, `admin-v2-3-leads`, …; git cannot hold `admin-v2/…` beside the `admin-v2` branch). Each branch starts from the one before it, and the owner merges them in order with merge commits. Each one can be built, tested, shipped and used without the next. Each stage that changes the database adds **one new migration file** (made with `npx supabase migration new`). The two applied migrations are never edited.

Every migration follows the existing rules:
- every new table gets RLS;
- no policy for `anon`;
- each new function has `execute` revoked from `public`, `anon` and `service_role`, and is added to the list in `tests/db/access.test.ts`.

Migrations are **expand first, contract later**. The app that is live while you push a migration keeps working until its pull request is merged. Old functions are only dropped in the last stage.

| Stage | Contents | Migration | My estimate |
|---|---|---|---|
| **0. Test bed** | The e2e Supabase stand-in runs the **real SQL** of `supabase/migrations` in PGlite instead of copying the rules in JavaScript (details after this table). A guard test lists every file that can read the secret key. A route-size script records each public route's JS, CSS and HTML size, so later stages can compare with `main`. No user-visible change. | none | 1.5 days |
| **1. Footer logo + Later list** | The white logo in the footer (J). Later items added to `docs/10-OPEN-ITEMS.md`. DESIGN.md §2 updated (the white logo is allowed on `--bg-dark`). | none | 0.5 day |
| **2. Roles and the record** | Owner and staff roles; names kept forever; the log cannot be changed; the last owner is protected; new admin layout (side menu, drawer, logo); Audit log becomes owner-only; My activity. | `…_admin_v2_roles_log.sql` | 3 days |
| **3. Leads, the daily work** | Assign, contact log, notes timeline, follow-up, outcome on close, "contacted us before", quick actions, search, filters, sorting, page sizes, views, bulk change, full history. | `…_admin_v2_leads.sql` | 5 days |
| **4. Delete and export, owner only** | Delete one or several leads with a confirm step and a reason; export becomes owner-only. | `…_admin_v2_delete_export.sql` | 1.5 days |
| **5. Team and settings** | Invite, role, remove (ban), reset authenticator, last sign-in; change password; own authenticator on and off; the firm's MFA policy. The secret-key module (D). | `…_admin_v2_team_settings.sql` | 4 days |
| **6. Visitors** | The cookie-free counter on public pages, its endpoint, the Visitors page. It is switched on only after the firm has updated its Privacy Policy (G6). | `…_admin_v2_visits.sql` | 3 days |
| **7. Dashboard** | Cards, needs attention, the seven charts, per-person table, my numbers, recent leads. | `…_admin_v2_dashboard.sql` (read functions only) | 3 days |
| **8. Contract and docs** | The weekly email of the chain head (L1, Monday morning Central time). Drop the replaced functions and retire `leads.staff_note` (after you confirm the notes migrated). Update the runbook, the architecture, database and security docs, and `02-SITE-STRUCTURE.md`. | `…_admin_v2_contract.sql` | 1 day |

**Total: about 22 working days of build time**, plus your review and push between stages. Realistically **5 to 6 weeks** on the calendar.

Each stage ends the way CLAUDE.md §3 asks:
- lint, typecheck, unit, `content:check` and build;
- the database tests on PGlite and on the Supabase image;
- e2e in Chromium and WebKit at 375 and 1440;
- Lighthouse on every public route;
- the Impeccable detector and the review skills;
- screenshots at 375 and 1440 in the pull request.

**Why Stage 0 comes first.** Today the e2e stand-in (`tests/e2e/stubs/supabase-admin.mjs`) copies each database function in JavaScript. Admin v2 adds about 30 functions. Copying them all would double the work, and the copy could drift from the real rules: a test could pass against the copy while the real function is wrong.

In Stage 0 the stand-in keeps its fake Auth (real ES256 tokens, the same people). Each `/rest/v1/rpc/<name>` call then runs the real migrations in PGlite, exactly as `tests/db/harness.ts` already does: `set local role authenticated` plus the JWT claims. From then on, every e2e test also exercises the real SQL. The existing e2e tests must pass unchanged on the new stand-in before Stage 1 starts.

---

## C. The database

### C0. Design in one picture

```
auth.users ──< people (user_id, full_name, email_at_invite, first_added_at)   never deleted
        └──< staff  (user_id, role owner|staff, added_at, added_by)           the access grant; deleted on removal
leads (+ assigned_to, follow_up_on, outcome, closed_at, email_norm, phone_digits)
lead_notes (id, lead_id, at, author_id, kind, body)                           add only
audit_log (id, at, user_id, action, lead_id, detail)                          add only
firm_settings (singleton: mfa_policy required|optional, updated_at, updated_by)
visits_daily (day, path, source, views, entries)                              counts only (Stage 6)
```

- **Why `people` beside `staff`.** You asked that a removed person's staff row is deleted. But the rule says the record must always show who did what. Today a removed person's log rows lose their name (the runbook says so). `people` keeps the name and is never deleted. `staff` is only the access grant. This is how I meet both requirements. It is not an extra feature.
- **Why notes are not in the log.** The log holds no personal data (today's rule). A note can contain personal data (what the client said). A deleted lead must lose its personal data, but the log must keep its record (3.3). So notes live in `lead_notes`, and the log records that a note was added (with its kind, never its text).
- **Function owners.** As today, the admin functions are `security definer` with an empty `search_path`. They are owned by roles that cannot log in and do not bypass RLS:
  - `lead_admin`: leads, notes, log;
  - a new **`firm_admin`**: `people`, `staff`, `firm_settings`, and a few `postgres`-owned helpers in the `private` schema for `auth.sessions`, `auth.mfa_factors` and `auth.users` (read: last sign-in, ban state).

  So a bug in a lead function cannot touch the team, and the reverse.
- **Column grants stay narrow.** `lead_admin` may update only `status`, `assigned_to`, `follow_up_on`, `outcome` and `closed_at` on `leads`. It gets no update on any contact field, and from Stage 3 no update on `staff_note`.

### C1. Every action is written by the database

There are two ways a row reaches the log, and neither can be skipped by the app.

1. **Reads** (list, lead, export, log, team, visitors, dashboard): the reading function writes its row in the same transaction as the read. No row means no data (today's rule, kept).
2. **Changes** (status, person, follow-up, outcome, notes, contact log, delete, role, team, settings): **triggers** on the tables write the row. So a change is logged whatever path made it, including the Supabase SQL editor (then `user_id` is null, "outside the admin", as today).

The person is always `auth.uid()` from the signed JWT, never a value the app sends. The time is the database's `now()`.

**The new actions** (the check constraint on `action` is replaced, keeping every existing value):

| Group | Actions |
|---|---|
| Existing | `view_list`, `view_lead`, `export`, `view_audit`, `status_changed`, `note_changed`, `deleted` |
| Leads | `assigned`, `follow_up_set`, `closed`, `note_added`, `contact_logged`, `bulk_changed` |
| Pages | `view_dashboard`, `view_activity`, `view_team`, `view_visitors` |
| Team | `member_invited`, `member_added`, `role_changed`, `member_removed`, `member_restored`, `mfa_reset`, `mfa_enrolled`, `mfa_removed`, `password_changed` |
| Settings | `mfa_policy_changed` |
| Stage 4 | `audit_downloaded` ("Downloaded the Audit log", L10; agreed on 2026-12-11: its own action, not `export` with a detail) |

`detail` never holds a lead's contents or a note's text. It holds, for example: `{from, to}` for a status or person change, `{kind}` for a contact, `{count, status, assignee}` for a bulk change, `{form, received_at, reason, notes}` for a delete.

### C2. Changes in Supabase Auth (authenticator, password, sign-in)

These happen inside Supabase Auth, not in our tables. The plan is a `postgres`-owned trigger on `auth.mfa_factors` (insert, verify, delete) and on `auth.users` (password changed). It writes `mfa_enrolled`, `mfa_removed` and `password_changed` with the user's id, whoever made the change.

**This must be proven first** (Stage 2, day 1, on the Supabase image). Supabase limits what the `postgres` role may do in the `auth` schema. If such triggers are refused, the fallback is:
1. the app calls a logging function in the same request, right after the Auth call succeeds;
2. a reconciliation view on the Team page compares the log with `auth.mfa_factors`, so a gap would show.

That fallback is weaker ("written by the app, checked by the database"). I will tell you which one we have before Stage 2 is merged.

### C3. Add only: the log and the notes

- No API role has `update` or `delete` on `audit_log` or `lead_notes`, and none ever had. The owner's functions do not offer it either.
- A `BEFORE UPDATE OR DELETE` trigger and a `BEFORE TRUNCATE` trigger on both tables raise an error **for every role, `postgres` included**. So the owner cannot change a row even from the SQL editor, by accident or on purpose, without first dropping the trigger.
- **One exception, by design:** when the owner deletes a lead (3.1), its notes are deleted with it, because they are that client's personal data. The notes trigger allows a delete only when the lead itself no longer exists (the cascade from the lead's delete). A note on a lead that still exists can never be deleted. The log keeps how many notes went with the lead. **Decision N-D5.**
- A correction is a new note ("Correction to the note of 10 Dec, 14:03: …"). The timeline can show a "Correct this" button that starts a new note quoting the time of the old one.
- **The honest limit.** Someone with the Supabase dashboard (the `postgres` role) can drop a trigger and then change rows. Nothing inside one database can stop its own superuser. Improvement **L1** (a tamper-evident chain) makes such a change *visible*. Without it, the protection against the superuser is only "it takes a deliberate DDL step".

### C4. Leads (Stage 3)

| Function (all `lead_admin`, all check `is_staff_mfa()`) | Does | Logged by |
|---|---|---|
| `admin_leads(search, filters, view, sort, dir, page, size)` | Page of the table. `size` must be 10, 20 or 30. `sort` comes from a fixed list. Search covers name, email, phone (digits only) and company. Filters: status, form, service, person (or "unassigned"), received from–to. Views: mine, unassigned, overdue, booked this week. Returns the rows and the total. | `view_list` with the filter (never the search text) |
| `admin_lead(id)` | The lead, the notes timeline, the history (newest 200 rows, every person, owner included), "contacted us before" (other lead ids, received date and status, matched on `email_norm` or the last 10 digits of the phone) | `view_lead` |
| `admin_assign(ids[], person or null)` | "I'll take it" is the same call with your own id. The person must be a current member. | trigger `assigned {from,to}` |
| `admin_log_contact(id, kind, note)` | `kind` is one of `no_answer`, `voicemail`, `emailed`, `spoke`. Adds a `lead_notes` row of that kind (note ≤ 500, optional). If the lead is New, it moves to Contacted. | triggers `contact_logged {kind}` and `status_changed {from:new, to:contacted, cause:first_contact}` |
| `admin_add_note(id, body)` | 1–2,000 characters | trigger `note_added` |
| `admin_set_follow_up(id, date or null)` | A date in Central time; clearing it is allowed | trigger `follow_up_set {from,to}` |
| `admin_set_status(ids[], status, outcome)` | `closed` requires `outcome` (`client`, `not_fit`, `no_reply`). Any other status clears it. | trigger `status_changed`, `closed {outcome}` |
| `admin_bulk(ids[], status?, outcome?, person?)` | At most 30 ids (one page). **One request, one transaction.** All or nothing. | one row per lead from the triggers, plus one `bulk_changed {count}` |

- **"Due today" and "overdue"** are computed in the database against today's date in `America/Chicago`.
- **New columns on `leads`:**
  - `assigned_to` (references `people`);
  - `follow_up_on` (date);
  - `outcome` (enum);
  - `closed_at`;
  - `email_norm` (generated: lower-case and trimmed);
  - `phone_digits` (generated: digits only, last 10).

  Indexes on `assigned_to`, `follow_up_on`, `email_norm` and `phone_digits`.
- **Search** uses `ILIKE` on the indexed list. For the few thousand leads a small firm gets in years, this takes a few milliseconds. A trigram index waits until there are more than 20,000 leads (an open item, not built now).
- **Check constraint:** a `closed` lead has an outcome. It is added `NOT VALID` first, so leads closed before v2 are not blocked (K).

### C5. The log: owner and "My activity" (Stage 2)

- `admin_audit(page, filters)`: **owner only** (today every staff member can read it). Filters: person, action, lead, date range. Logged as `view_audit`.
- `admin_my_activity(page)`: every member, only rows where `user_id` is the caller. Logged as `view_activity`.
- A lead's history (inside `admin_lead`) shows every row about that lead, by anyone, the owner's included (R3).

### C6. Delete (Stage 4)

`admin_delete_leads(ids[] ≤ 30, reason 10–300 characters)` is owner only. It is checked with `is_owner_mfa()` in the function **and** with an RLS delete policy on `leads` for `lead_admin`.

It stores the reason in a transaction-local setting. Then the existing delete trigger, extended, writes one `deleted` row per lead:

```
detail = {form, received_at, reason, notes: <count>}
```

The row has no name, email, phone or message. The same trigger also logs a delete made outside the admin (reason empty, user null).

The screen tells the owner not to put names or contact details in the reason. The reason is also length-limited.

### C7. Export (Stage 4)

`admin_export_leads(filters)` becomes owner only (`is_owner_mfa()`). It is logged as today, with the filter and the row count. The route handler `/admin/leads/export` checks the owner too. The CSV rules (D6) are unchanged.

### C8. Team (Stage 5)

These are `firm_admin` functions. All are owner only, and all write their own log row in the same transaction:

| Function | Does |
|---|---|
| `team_list()` | Every person: name, email, role, added, **last sign-in**, authenticator yes/no, removed yes/no. Logged as `view_team`. |
| `team_begin_invite(email, name, role)` | Refuses an email that is already a member. Writes `member_invited` before the email is sent (D). |
| `team_add_member(user_id, name, role, invite_row)` | After Supabase created the user: `people` + `staff` rows. Logged as `member_added`. |
| `team_set_role(user_id, role)` | Logged as `role_changed {from,to}`. The last-owner rule applies (C9). |
| `team_remove(user_id, reason)` | Deletes the `staff` row (access ends at once), then deletes the person's sessions (`auth.sessions`), so an open browser loses access too. Logged as `member_removed`. The ban is the next step (D). The user and `people` row stay. |
| `team_restore(user_id, role)` | Re-invite of a removed person: the same account (one account per person). Logged as `member_restored`. |
| `team_reset_mfa(user_id)` | Deletes that person's `auth.mfa_factors` and `auth.sessions`, as the lost-phone runbook does today in the SQL editor. Logged as `mfa_reset`. |

### C9. Roles, the last owner, one account per person (Stage 2)

- `staff.role` is `owner` or `staff`, default `staff`. `is_owner_mfa()` = `is_staff_mfa()` and role `owner` and `aal2`.
- **The last owner.** A trigger on `staff` refuses any update or delete that would leave no owner. It locks the owner rows first (`for update`), so two owners demoting each other at the same moment cannot both succeed. This covers the SQL editor too.
- **One account per person.**
  - Supabase already allows one account per email.
  - `people` is unique on the lower-cased email.
  - Invitation refuses an email that is already a member.
  - A removed person comes back as the same account (`team_restore`), never a new one.
  - Each person has their own authenticator on their own phone.

  What no database can prove is that one human does not hold two email addresses. That stays the owner's rule when inviting. The Team page shows everyone, so a duplicate is easy to see.

### C10. Settings (Stage 5)

- `firm_settings` is a single row: `mfa_policy` `required` (default) or `optional`.
- `settings_set_mfa_policy(policy, acknowledged boolean)` is owner only. It refuses unless `acknowledged` is true (the warning was shown and ticked). It is logged by trigger as `mfa_policy_changed {from,to}`.
- Password and own authenticator changes go through Supabase Auth and are logged by the `auth` triggers (C2). The rules are in E.

### C11. Dashboard and visitors (Stages 6–7)

- `admin_dashboard(week_start, week_end, new_before)`:
  - the cards and comparisons;
  - "needs attention" (New received before `new_before`, overdue, unassigned);
  - each chart's series;
  - the per-person table (filled only for the owner);
  - "my numbers" for the caller.

  It returns one JSON value and is logged as `view_dashboard`.
- **One business day** is defined as **8 office hours** after the lead arrived (N-D3). The cutoff `new_before` is computed in the app from `content/site.json` `hours_schema` (`Mo-Fr 09:00-17:00`) in `America/Chicago`. The code is unit-tested across weekends, evenings and both daylight-saving changes. The database stays simple.
- `admin_visits(from, to)` returns visits per day, top pages, sources, and leads per visit. Logged as `view_visitors`.

### C12. The tests (`tests/db/`, PGlite locally and in `check`, the real Supabase image in the `database` job)

Every rule below is a separate test, run as each identity:
- signed out, `aal1`, not a member, a removed member;
- staff with MFA;
- staff at `aal1` under each policy;
- owner;
- `postgres` (the SQL editor).

| Rule | Test |
|---|---|
| No function gives data without a log row | each read function: rows returned ⇒ exactly one new log row with the caller's id |
| A change is logged from every path | each change done through the function, and as `postgres` (user null) |
| **The owner cannot edit or delete a log entry or a note** | as owner: `update`/`delete` on `audit_log`, `lead_notes` → 42501; as `postgres`: update, delete, truncate → error from the trigger; no function exists that edits either (the function list test) |
| A note goes only with its lead | delete a note while its lead exists (as `postgres`) → error; delete the lead → its notes go, the `deleted` row counts them |
| **Staff cannot export** | `admin_export_leads` as staff → 42501, no rows, no log row |
| **Staff cannot delete** | `admin_delete_leads` as staff → 42501; nothing deleted |
| **Staff cannot reach Team or firm settings** | every `team_*` and `settings_*` function as staff → 42501 |
| Staff cannot read the full log | `admin_audit` as staff → 42501; `admin_my_activity` returns only their own rows |
| Staff see the owner's actions on a lead | owner changes a lead; staff `admin_lead` history contains that row with the owner's name |
| Last owner | demote, remove, or delete the only owner, as the owner and as `postgres` → error; with two owners one can go |
| Removed member | `staff` row gone → every function refuses at once, even with a valid `aal2` session; their name still shows in history |
| Closing needs an outcome | `closed` without outcome → error |
| First contact | contact on a New lead → Contacted, two log rows; on a Booked lead → status unchanged |
| Bulk | 31 ids → refused; one bad id → nothing changed (all or nothing); one `bulk_changed` row |
| Page size | 10, 20, 30 accepted; 25 or 1000 refused |
| Sort | an unknown sort column → refused (no SQL built from the input) |
| Delete | reason missing or too long → refused; the `deleted` row has no name, email, phone or message; 31 ids → refused |
| Visits | (G) `record_visit` refuses without the right token (L7), for every role; no other function is open to `anon`; an unknown path or source is stored as `other`; no column can hold an IP |
| MFA policy | every case in E |
| Function list | the existing test that lists exactly which functions each API role can run, extended with every new function |

**Existing tests that change.** This needs your confirmation, **N-D1**. Your requirements take two rights away from staff: reading the full audit log, and exporting. The existing tests prove that "staff" can do both (`tests/db/access.test.ts`: export and audit page; `tests/e2e/admin-flow.spec.ts`: export). No test is deleted or loosened:
- each such test keeps its exact assertions, run as an **owner**;
- a new test proves that staff are now refused.

In the e2e stand-in, `staff@example.test` becomes an owner, and a new `helper@example.test` is staff. The leads list moves from `/admin` to `/admin/leads` (`/admin` becomes the Dashboard). The e2e tests that open `/admin` for the list follow it, with the same assertions. Every other existing test stays exactly as it is.

---

## D. The secret key

**Today:** `SUPABASE_SECRET_KEY` is read only in `src/lib/forms/env.ts`. It is used only by `src/lib/forms/store.ts`, and only through the Server Action `submitLead`. In the database, `service_role` may only insert a lead.

**What the key really allows.** The Supabase secret key also opens Supabase's Auth admin API. With it, anyone can:
- change any user's password;
- delete any authenticator;
- create users.

That is true today already, whatever the database grants. So the key is equal to taking over the owner's account, and it must be handled that way.

**Where it will be used in v2.** Only for what Supabase can do no other way:

| Use | File | Why it needs the key |
|---|---|---|
| Lead forms (unchanged) | `src/lib/forms/store.ts` | insert a lead |
| **Invite** a person (the existing "Invite user" email from `08-SETUP.md`) | `src/lib/team/auth-admin.ts` → `inviteUser(email)` | only Auth can create an account and send the invitation |
| **Ban** a removed person; lift the ban on restore | `src/lib/team/auth-admin.ts` → `banUser(id)`, `unbanUser(id)` | only Auth can ban |
| ~~Visits (Stage 6)~~ | — | **Not with the key** (L7 as agreed): `/v` calls `record_visit` with the publishable key and the `VISIT_TOKEN` (G2). |

Not through the key:
- reset authenticator, end sessions, last sign-in, roles: database functions run with the owner's own session (C8);
- change password, own authenticator: the person's own session.

**How `auth-admin.ts` is guarded:**
1. `import "server-only"`. It creates its client per call (`persistSession: false`, `autoRefreshToken: false`). It never returns the client.
2. **Only `src/actions/team.ts` may import it.** An ESLint `no-restricted-imports` rule and a unit test fail on any other importer. The Stage 0 guard test lists every file that reads `SUPABASE_SECRET_KEY` and fails on a new one.
3. Every team action, in this order:
   1. **origin check**: Next.js's own Server Action origin check, plus `Sec-Fetch-Site: same-origin` and `Origin` = host, as `src/lib/admin/origin.ts` does for route handlers;
   2. **owner + MFA check** in the app (`requireOwner()`: `is_owner_mfa()` with the owner's session);
   3. Zod validation;
   4. **the database step first** (`team_begin_invite` or `team_remove`). It checks owner + `aal2` again inside the database and writes the log row. If it refuses, the key is never used;
   5. **then** the Auth call;
   6. then the closing database step (`team_add_member`, or a `member_removed` detail `{banned: true|false}`).
4. **What is logged:** `member_invited` (who invited whom, which role), `member_added`, `member_removed {banned}`, `member_restored`. If the Auth call fails after the database step, the log shows the attempt and the screen says what to retry. A removed person has already lost access at the database step, so a failed ban never leaves access open.
5. Logs carry only short failure codes (`[team] invite failed (auth:429)`), never an email or the key.

---

## E. The MFA policy

### E1. The rule, in the database (`public.is_staff_mfa()`, replaced in Stage 5)

The name stays (every policy and the app use it). Its meaning becomes "meets the firm's sign-in rule".

```
true when ALL of these hold:
  1. the session in the token still exists, is not past not_after,
     and was created less than 8 hours ago                        (unchanged)
  2. the caller has a staff row                                   (unchanged)
  3. EITHER  the token's aal is aal2
     OR all of:
        - the token's aal is aal1
        - the caller's role is staff (never owner)
        - firm_settings.mfa_policy = 'optional'
        - the caller has NO verified factor in auth.mfa_factors
```

What follows:
- **Required** (the default, as today): only `aal2` passes.
- **Optional, the person has an authenticator**: they must pass it. An `aal1` session is refused because a verified factor exists.
- **Optional, no authenticator**: password alone passes (staff only).
- **Owner**: always `aal2`.

The policy and the factors are read on every call. Switching back to Required, or a staff member adding an authenticator, takes effect on the next request, with no sign-out needed. An unverified, half-finished enrolment counts as "no factor".

`is_owner_mfa()` = `is_staff_mfa()` and role `owner` and `aal2`.

### E2. In the app (`src/lib/admin/access.ts` and the sign-in steps)

`readAccess()` keeps today's states and adds one database call, `admin_whoami()`. It returns `role`, `has_factor`, `policy` and `allowed`. The app then decides:

*As built (Stage 5):* the call is a new function, `admin_me()`, so that `admin_whoami()` answers the live app exactly as before while the migration is pushed (expand only); `admin_whoami()` goes in Stage 8. The block or unblock in Supabase Auth is logged by its own function, `team_log_sign_in()` (`sign_in_blocked` / `sign_in_unblocked` with the outcome), and an invitation nobody accepted can be sent again or withdrawn (`team_resend_invite()`, `team_withdraw_invite()`).

| Token | Database answer | App state | Screen |
|---|---|---|---|
| none / invalid | — | signed-out | sign-in |
| older than 8 h | — | expired | sign-in |
| aal1, has factor | not allowed | needs-code | 6-digit code |
| aal1, no factor, required or owner | not allowed | needs-enrol | set up the authenticator |
| aal1, no factor, optional, staff | allowed | staff | admin, with a "Set up an authenticator (recommended)" note |
| aal2 | allowed | staff / owner | admin |
| any | no staff row | no-access | as today |

The proxy, every page, every action and every route handler use this. The database still decides last.

**Turning one's own authenticator off** (staff, only when the policy is optional):
1. The Settings form asks for a current 6-digit code.
2. The action runs `challenge` + `verify` with it (a fresh proof), then `unenroll`.
3. Supabase Auth also requires an `aal2` session to remove a verified factor (confirmed by a test in Stage 5).

The owner never sees the button, and an owner without a factor is refused by the database anyway.

### E3. Tests

Each case is tested in `tests/db` (PGlite and the Supabase image), in `tests/unit/admin/access.test.ts` (the app's mapping), and in e2e for cases 1, 4, 6 and 7:

| # | Case | Expected |
|---|---|---|
| 1 | Required, staff with factor, aal1 | refused (database); app asks for the code |
| 2 | Required, staff with factor, aal2 | allowed |
| 3 | Required, staff without factor, aal1 | refused; app shows set-up |
| 4 | Optional, staff with factor, aal1 | refused; app asks for the code |
| 5 | Optional, staff with factor, aal2 | allowed |
| 6 | Optional, staff without factor, aal1 | **allowed** |
| 7 | Optional, owner without factor, aal1 | refused; app shows set-up |
| 8 | Optional, owner with factor, aal1 | refused; code |
| 9 | Owner, aal2 (either policy) | allowed |
| 10 | Optional → Required while case 6 is signed in | next call refused |
| 11 | Only an unverified factor, optional, staff, aal1 | allowed (counts as none) |
| 12 | Staff turns the factor off without a code, or with a wrong code | refused, factor kept, attempt not logged as removal |
| 13 | Policy change without the warning ticked | refused |
| 14 | Staff tries to change the policy | 42501 |

---

## F. Who may do what

| Action | Owner | Staff | Logged as |
|---|---|---|---|
| Sign in, sign out, reset own password | ✅ | ✅ | Auth (and `password_changed`) |
| Dashboard (firm-wide) | ✅ | ✅ | `view_dashboard` |
| Dashboard: per-person table | ✅ | — | (same row) |
| Dashboard: my own numbers | ✅ | ✅ | (same row) |
| Leads table, search, filters, views | ✅ | ✅ | `view_list` |
| Open a lead (details, notes, full history) | ✅ | ✅ | `view_lead` |
| Assign / "I'll take it" / unassign | ✅ | ✅ | `assigned` |
| Contact log, notes, follow-up | ✅ | ✅ | `contact_logged`, `note_added`, `follow_up_set` |
| Status, close with outcome | ✅ | ✅ | `status_changed`, `closed` |
| Bulk status or person (≤ 30) | ✅ | ✅ | one row per lead + `bulk_changed` |
| Visitors page | ✅ | ✅ | `view_visitors` |
| My activity | ✅ | ✅ | `view_activity` |
| Change own password | ✅ | ✅ | `password_changed` |
| Own authenticator off / on | on only (off never) | when policy is optional | `mfa_removed`, `mfa_enrolled` |
| **Export CSV** | ✅ | ❌ | `export` |
| **Delete leads** | ✅ | ❌ | `deleted` |
| **Full audit log** | ✅ | ❌ | `view_audit` |
| **Audit log as CSV** (L10) | ✅ | ❌ | `audit_downloaded` |
| **Team: see, invite, role, remove, restore, reset authenticator** | ✅ | ❌ | `view_team`, `member_*`, `role_changed`, `mfa_reset` |
| **Firm settings (MFA policy)** | ✅ | ❌ | `mfa_policy_changed` |
| Edit or delete a log row or a note | ❌ | ❌ | (impossible) |
| Change a lead's name, email, phone, message, form or date | ❌ | ❌ | (impossible: no column grant) |
| Remove or demote the last owner | ❌ | ❌ | (refused) |

**What a signed-in staff member must not be able to do. Each item is an e2e and/or database test:**
- Open `/admin/audit`, `/admin/team` or the Firm part of `/admin/settings`: they get the admin's "not found" page, and the menu does not show them.
- Post the export (`/admin/leads/export`), the delete, team or policy actions directly, even with a hand-made request: 403 / 42501, with nothing done.
- Call any owner function through the Data API with their own token: 42501.
- Edit or delete a note or a log row, by any path.
- Change a lead's contact details.
- See another person's "My activity", or the full log.
- Turn off their authenticator while the policy is Required, or without a current code.
- Make themselves owner.
- Remove the last owner.

---

## G. The visitor counter (Stage 6)

### G1. Recommendation: our own small counter, not Google Analytics

| | Own counter (recommended) | Google Analytics 4 |
|---|---|---|
| Script on every page | ~0.4 KB gzip, our own code, after the page is idle | gtag.js, roughly 70–100 KB gzip, from Google |
| Effect on the speed budget | none measurable (proved in J) | real TBT cost on a mid-range phone; risks Performance < 95 |
| Cookies / storage | none | `_ga` cookies; consent questions |
| Cookie banner | not needed | usually expected; CLAUDE.md §5 says no trackers unless asked |
| CSP | unchanged (`connect-src 'self'`) | must add Google's hosts to `script-src`, `connect-src`, `img-src` |
| Data goes to | the firm's own Supabase database | Google |
| Shown in | the admin (Visitors, Dashboard) | Google's dashboard, separate login |
| Accuracy | counts visits, not unique people (see G3); bots mostly filtered | unique users, demographics, much more detail |
| Cost to build | about 3 days | about 0.5 day, plus Privacy Policy and CSP changes |

For a CPA firm whose visitors want trust and speed, the counter answers the three questions you asked, keeps every page fast, and sends no visitor data to anyone. If you later want ad-campaign attribution or audiences, that is when GA (or Vercel Web Analytics) earns its cost.

### G2. How a page view is recorded without slowing a page or making it dynamic

- A tiny client component, `<VisitBeacon/>`, lives in the public layout (`src/components/layout/`), not in the admin. Pages stay static: it renders nothing, and the server does nothing for it at build or visit.
- It sends one **`GET`** request per page view: `fetch('/v?p=…&r=…&e=…&u=…', {keepalive: true, credentials: 'omit', headers: {'X-Visit': '1'}})`. It is not a POST (correction 1, 2026-12-10): the firewall's rule counts every POST per address, and a page view must never use up a real visitor's form budget. It is sent:
  - only after the page has loaded and the browser is idle (`requestIdleCallback`, with a 3-second fallback);
  - on each client-side navigation (`usePathname`);
  - **not** while the page is prerendered or hidden (`document.prerendering`, `visibilityState`);
  - **not** from automated browsers (`navigator.webdriver`).
- Query, about 60 bytes: `p=/services/tax&r=google&e=1` (and `u=1` with L8, see G3).
  - `p` is the path.
  - `r` is the *source* worked out in the browser from `document.referrer`. Only a category goes out: `direct`, `google`, `bing`, `duckduckgo`, `yahoo`, `facebook`, `instagram`, `linkedin`, `x`, `youtube`, `email`, `other-site`. Never the full referring address.
  - `e` = 1 for the first page of a visit: no referrer from this site, and not a reload. Known without storage.
- `/v` is a Route Handler (`src/app/v/route.ts`, `GET` only). It is dynamic: it reads the request, so neither the CDN nor the browser can cache it (`Cache-Control: no-store`). It is outside `/admin` and outside every page, so no page changes. It answers `204` at once and finishes the write after the answer (`after()`). The visitor never waits.
- **L7 as agreed:** `/v` calls `record_visit(token, path, source, entry, unique)` with the **publishable key**, not the secret key. `record_visit` hashes the token (SHA-256) and compares it with the hash in a private table (`private.visit_token`), and refuses otherwise. The token is the server's own environment variable `VISIT_TOKEN` (32 random bytes), read only in `src/lib/visits/`. The database keeps only its hash. Changing it means one SQL `update` of the hash and one variable in Vercel.
- `src/proxy.ts` still matches `/admin/:path*` only.
- **CLAUDE.md §0 and `docs/00-PERFORMANCE.md` change with it.** Today they say that no public request runs server code except form submissions, never `no-store` on a public route, and `"use client"` only for the menu, dropdown, search and forms. `/v` and `<VisitBeacon/>` are a deliberate exception, agreed with the owner for the counter. Stage 6 adds that exception to both files, worded narrowly (one route, `GET`, no page changes), and the owner approves the wording in that pull request.

### G3. What is stored, and nothing more

`visits_daily (day, path, source, views, entries)`, one row per day × page × source. Each beacon adds 1 to `views` (and to `entries` when `e` = 1).
- No IP address, no user agent, no time of day, no identifier. A row cannot be tied to a person.
- "People per day" is shown as **visits** (`entries`): one person who comes back twice in a day counts twice.
- **L8 (agreed):** unique people per day are counted too. In the server, `/v` computes SHA-256 of (a random salt for the day + IP + user agent). The salt lives only in the database's private table for that day and is replaced at midnight Central. It adds the hash to `private.visitors_today`; if it was new, it adds 1 to that day's `people`. At midnight the day's hashes and salt are deleted; only the count stays. No IP or hash is ever kept beyond the day. The Privacy Policy paragraph (G6) must mention it.

### G4. Protection against misuse and against filling the database

- **Bounded by design.**
  - `path` must be one of the site's known routes (a fixed list in the migration, kept in step with `tests/e2e/routes.ts`); anything else is stored as `other`.
  - `source` must be one of the 12 categories.
  - So at most about 20 × 12 = 240 rows a day (under 90,000 a year), whatever an attacker sends. Counts can be inflated, but the table cannot grow beyond that.
- **The endpoint refuses:**
  - any method but `GET` (a `HEAD` or `OPTIONS` gets nothing; CORS is never answered);
  - a query over 200 bytes, or one that is not that exact shape (Zod);
  - **in place of the `Origin` check** (a browser sends no `Origin` on a same-origin `GET`):
    - `Sec-Fetch-Site: same-origin`, `Sec-Fetch-Mode: cors` and `Sec-Fetch-Dest: empty`, which a browser sets itself and a page cannot forge; a link, image, prefetch or top-level visit to `/v` carries other values and is refused;
    - the custom header `X-Visit: 1`: another site's page cannot send a custom header to us without a CORS preflight, which `/v` never answers;
    - a `Referer` whose origin is the site (sent by the site's `strict-origin-when-cross-origin` policy on same-origin requests);
  - a host that is not one of the live hostnames (preview and local builds count nothing);
  - a known bot user agent (a short list in our own code: crawlers, `Lighthouse`, `HeadlessChrome`, curl, and the like).

  A refused request also gets `204`, so a prober learns nothing. It is not written.
- **Database:** `record_visit()` is the only function `anon` may run (the publishable key, L7 as agreed). It refuses unless the token's hash matches `private.visit_token`, increments with `insert … on conflict do update`, and can do nothing else. It is a function grant, not a table policy: `anon` still has no policy on any table (CLAUDE.md §5).

### G5. The firewall rule that limits every POST

The beacon is a `GET`, so the existing rule (20 POSTs per minute per IP) never counts it. Many visitors behind one mobile-network address cannot use up a real visitor's form budget by reading pages. A Stage 6 test checks that the beacon is a `GET` and that 30 page views followed by a form submission send the form.
- **What limits `/v` instead:** each request is cheap (it answers 204 before the database write), and the table cannot grow beyond its bound (G4). **On Pro (launch, N-D11):** a separate rule "Visit counter": method `GET`, path `/v`, 60 per minute per IP, deny for 1 minute. It is an owner step in the firewall, not code.
- On Hobby (one rate-limit rule), `/v` is protected by the checks in G4 and the bounded table. A flood can inflate counts but cannot harm the forms or fill the database.

### G6. What the Privacy Policy must say (for the firm; I do not write legal text)

The firm needs to add a short paragraph to `content/pages/privacy.json`, in its own words. It should cover:
- the site counts visits to its pages with its own tool, without cookies or any storage on the visitor's device;
- for each page it records only the page address, the date, and the type of site the visitor came from (for example "a search engine"); it stores no IP address and nothing that identifies a person;
- the hosting provider processes IP addresses briefly to deliver the site and protect it (as for any website);
- the counts are kept in the firm's own database and shared with no one.

**The counter stays off in production** until that text is approved. A content value `analytics.visit_counter` (`off` / `on`) controls it, set by the firm, the same way `ga4_id` works today. This is a feature setting, not a check that can be turned off.

*As built (Stage 6):*
- **The person value (L8)** never carries the address to the database. `/v` sends a keyed SHA-256 of (the Central date + IP + browser string), with `VISIT_TOKEN` as the key; the database salts it again with the day's random salt and keeps it for that day only. So `u=1` is not sent by the beacon: the server works out the person itself.
- **"Deleted at midnight"** happens with the first `record_visit` of the next day (Central time), not by a scheduled job: there is no `pg_cron` on the test databases, and no other job runs on the site. Until that first call, the day before's hashes stay in the private table, where nothing reads them; the Visitors page reads only counts.
- **Limits (G4):** a day holds at most 16 pages × 13 sources rows (the 12 sources and `other`), and at most 20,000 people; beyond that, page views are still counted but no more hashes are kept.
- **Who writes:** `record_visit` is owned by a new role, `visit_counter` (no login, no RLS bypass, rights on the visit tables only). `admin_visits` is owned by `lead_admin`, which may only read the counts.
- **Off means no code at all:** `next.config.ts` writes the setting into the build as a constant (`process.env.VISIT_COUNTER`), and `site-chrome.tsx` loads the beacon only in an "on" build, so with "off" every public page is byte-for-byte what it was before Stage 6 (JS, CSS and HTML; `scripts/route-sizes.mjs`).
- **CI:** the committed content keeps the counter off; a `visits` job switches it on in its own checkout (`scripts/visit-counter-on.mjs`) and runs the "on" e2e tests, the public CSP and scope tests, and Lighthouse on three routes.
- **The Visitors page** shows tables (per day, or per month for 12 months; pages; sources) and four counts. The charts come with Stage 7 (H).

### G7. Bots

Four layers, none perfect:
1. `navigator.webdriver` (automated browsers do not send);
2. the user-agent list on the server;
3. the beacon needs JavaScript and runs after idle (most simple crawlers do neither);
4. the origin and fetch-site checks (scripts posting from elsewhere).

Search engines that render JavaScript (Googlebot) are caught by layer 2.

---

## H. Charts (Stage 7)

**No new dependency.** The charts are server-rendered SVG built in our own small components (`src/components/admin/charts/`): bar, line, and a two-series line for visitors to leads.

- **Under the nonce CSP with no `'unsafe-inline'`:** the SVG uses only attributes (`x`, `y`, `width`, `height`, `d`) and classes. It uses no `style=""` and no inline script. It needs no JavaScript at all, so the admin's strict policy holds without exceptions. The CSP e2e test opens every new admin page and requires zero violations.
- **Values on hover and on keyboard focus:** each bar or point is a link (`<a>` inside the SVG), so it is focusable. Its value shows in a label next to it, through CSS `:hover` and `:focus-visible` (the label is in the SVG, hidden until then). It has an accessible name: "Contact form: 14 leads".
- **A click filters the table:** the same link goes to the matching filtered address, for example `/admin?form=contact#recent` (the dashboard's recent-leads table, filtered) or `/admin/leads?received=2026-12-03`. It works with the keyboard and without JavaScript, and the filter shows as a removable chip above the table.
- **A data table for each chart:** under each chart, a "Show as a table" disclosure (`<details>`) holds a real `<table>` with a caption. It is there for everyone, and screen readers get the same data. The SVG has `role="img"` and a summary label. Its links stay reachable.
- **Range:** 30 days (default), 90 days, 12 months, as links.
- **Colors:** DESIGN.md tokens only. Series differ by shape and label too, not by color alone.

Charts would earn a library only if you later want zoom, brushing or animated transitions. Chart.js is roughly 70 KB gzip and Recharts roughly 100 KB; either would be admin-only.

*As built (Stage 7):*
- **The function** is `admin_dashboard(week_start, week_end, new_before, from, form, service, heard)`: `from` starts the charts' range, and the last three filter the recent leads (an empty `service` or `heard` means "not given"). Read only; it writes nothing but its `view_dashboard` row.
- **Office time stays in the app** (`src/lib/admin/business-time.ts`): the hours from `business.hours_schema`, the closed days from `business.holidays` (L9, empty by default), America/Chicago. "New for more than one business day" is a lead still New that arrived before the instant 8 office hours back from now (N-D3: a lead at Friday 4 pm is late from Monday 4 pm). Time to first contact (L5) is the median office hours from received to the first contact entry; leads not contacted yet are counted beside it, not in it.
- **"Overdue" is the Leads list's own rule** (a follow-up date before today, Central time), so the Dashboard counts the same leads as the list's Overdue view (checked on the live rows). The holidays reach "Due today" through the follow-up buttons: the next business day skips them, so no follow-up is set for a day the office is closed.
- **Clicks:** form, service and "how did you hear" bars filter the Dashboard's recent leads (`/admin?form=contact#recent`), shown as a removable chip with "See them all in Leads" where the list has that filter; the status bars and every point in time open the Leads list filtered by status or date (`/admin/leads?from=2026-12-03&to=2026-12-03`).
- **Ranges:** 30 days per day, 90 days per week (from Monday), 12 months per month.
- **Bars** show their value all the time (names and values are HTML text, so long service names wrap on a phone; the bar is SVG). **Lines** show a point's value on hover and on keyboard focus. Horizontal positions are percentages, so text and markers keep their real size at 375 and 1440.
- **The two chart drawings (`line-chart.tsx`, `bar-chart.tsx`) and the chip's cross are client components** with no state and no effect: they are drawn on the server and work without JavaScript, and their small script (admin only) only hydrates them. The reason is the CSP: the Dashboard's page streams, and React may send a large server-rendered tree in parts; a part arriving inside an `<svg>` is parked in `<svg style="display:none">`, which the admin's CSP refuses (found by the e2e CSP check, dozens per page). A client component receives plain data and draws its whole `<svg>` at once, so the page can only pause around it, in HTML (`<div hidden>`, no style). Raw HTML (`dangerouslySetInnerHTML`) was not used: docs/06-SECURITY.md allows it in `json-ld.tsx` only.
- **The SVG's role is `group`, not `img`,** with the summary as its label: `img` would hide the links inside it from screen readers.
- **Visitors to leads** is two aligned charts (visits, then leads), each with its own scale: two measures of different size on one chart need two y-axes, which misleads. Two series on one chart (visits and people) use `--color-primary` with circles and `--color-tertiary` with squares and a legend (the pair passes the colour-vision checks).
- **Sign-in lands on the Dashboard.** An old link to the list (`/admin?status=new&page=2`) still goes to the Leads page with its filters (the Dashboard's own filters have other names).
- **The Visitors page** gets its chart (visits and people) above its table.

---

## I. Screens at 375 and 1440

**Shell (Stage 2).**
- **1440:** a fixed left menu, 240 px wide, with the firm's logo at the top. The logo is the existing colour logo on white, 40 px tall, `alt` = firm name, linking to the Dashboard. The items have icons and text. The current page is marked (`aria-current`). Below them: the person's name and role, and Sign out. Owner-only items are not rendered for staff.
- **375:** a top bar (logo, menu button). The menu is a drawer from the left:
  - a native `<dialog>`, with focus trapped by the browser;
  - Escape and the backdrop close it, and focus returns to the button;
  - links are 48 px tall.
- **760–1080:** the menu becomes icons only, with text in a tooltip and the accessible name.
- Every page has `loading.tsx` (a skeleton of the page's shape, no layout shift) and uses the existing `error.tsx` ("not available right now", no details).

| Screen | 1440 | 375 | Empty | Error / refused |
|---|---|---|---|---|
| **Dashboard** `/admin` | 6 cards in one row; "Needs attention" (three short lists with counts and links); charts in a 2-column grid; owner's per-person table; recent leads (10) | Cards 2 per row; attention lists stacked; charts one per row (full width, table under each); per-person as a list | "No leads yet. New ones appear here as soon as a form is sent." | error.tsx |
| **Leads** `/admin/leads` | View tabs (All, My leads, Unassigned, Overdue, Booked this week); search; filter bar; table with checkboxes, person, follow-up badge ("Due today", "Overdue"), "Before" mark; sort by column header; rows-per-page; bulk bar appears when rows are ticked | Views as a scrolling chip row; search; "Filters" opens a panel; rows become cards (name, status, person, follow-up, date); tick boxes stay; the bulk bar is fixed at the bottom | "No leads match. Clear the filters." / "No leads yet." | error.tsx; a refused bulk change shows which leads were not changed (none, all or nothing) |
| **One lead** `/admin/leads/[id]` | Two columns. Left: details, quick actions (Call `tel:`, Email `mailto:` with today's safety rule, Copy number with a "Copied" message), "Contacted us before" links. Right: person (select + "I'll take it"), status (Close opens the outcome choice), follow-up date, the four one-click contact buttons with optional note, note box, then one timeline of notes, contacts and history | One column in that order; the contact buttons are a 2×2 grid of 48 px buttons | No notes: "No notes yet." | Not found → the admin's not-found page |
| **Delete** (owner, from the table or the lead) | A `<dialog>`: how many leads, their received dates; a required reason field (10–300 characters, "do not include names or contact details"); type `DELETE` to enable the red button | Full-screen dialog | — | Refused: the dialog says so, nothing deleted |
| **Visitors** `/admin/visitors` | Range links; visits per day (chart + table); top pages; sources; leads per 100 visits | Stacked | "No visits counted yet." (and, while off: "The visit counter is off until the Privacy Policy is updated.") | error.tsx |
| **My activity** `/admin/activity` | My log rows, 50 a page, newest first: time, action in words, lead link | Same, as a list | "Nothing yet." | error.tsx |
| **Audit log** `/admin/audit` (owner) | Today's table plus filters: person, action, lead, dates | List | — | Staff → not-found |
| **Team** `/admin/team` (owner) | Table: name, email, role, authenticator, last sign-in, status; per row: role, Reset authenticator, Remove (each with a confirm dialog); "Invite a person" dialog (name, email, role) | Cards | Just the owner: "Only you so far. Invite a colleague." | Staff → not-found; a failed invite or ban says what to retry |
| **Settings** `/admin/settings` | My account: change password (current code + new password twice); authenticator status and the on/off control when allowed. Firm (owner only): MFA policy radio, the FTC Safeguards Rule warning, a required tick box, Save | Stacked | — | Wrong code → field error |
| **Sign-in** (existing) | Unchanged, except: when the policy allows, a staff member without an authenticator is let in, and the Dashboard shows "Set up an authenticator (recommended)" | Same | — | — |

Buttons follow DESIGN.md §7 (48 px). Every pending action shows the `<Spinner />` (CLAUDE.md frontend rule 3). All text comes from `content/admin.json`.

---

## J. Performance proof

### J1. The footer logo (measured on 2026-12-10)

> **Update 2026-12-14:** the owner sent a new white logo. It is committed, trimmed the same way (364×112 → 341×88), as `public/images/brand/shafiq-hasan-cpa-logo-white-v2.png`, and `…-logo-white.png` is gone from the repo (a new name, because images are cached for 31 days). The lines below are the record of the first file.

- The file is `public/images/brand/shafiq-hasan-cpa-logo-white.png` (the expected name; it is not committed yet).
- It is 1,672 × 941 px and 340 KB. The real logo inside it is 1,565 × 399 px: **about 58% of its height is empty transparent space.** The shape of the logo itself (3.9 : 1) matches the colour logo (3.8 : 1).
- **The plan:**
  - Commit a copy with only the transparent margin removed (lossless; the logo itself is not cropped or changed), about 1,565 × 399. **N-D2.**
  - Show it through `next/image`, the same height as the header logo: 48 px tall in the footer (40 px on phones), `width`/`height` set, `loading="lazy"`, `sizes` of the real width. (First built at 40 px and 32 px; raised to the header's height in PR #16.)
  - The optimizer serves about a 320 px wide copy: **about 4–6 KB in AVIF** (a 96 px-tall trimmed copy measured 12 KB in WebP and 14 KB as PNG). The 340 KB file is never sent.
  - `alt` = the firm name; it stays a link to `/`, as the text is today.
  - DESIGN.md §2 is updated: the white logo replaces the white text on `--bg-dark`.
- It is in the footer on every page, below the first screen on phones, so it can be neither the largest paint nor a layout shift. Its box is reserved.
- I will check it side by side with the colour logo before using it. DESIGN.md says the files are never redrawn, and this one must be the firm's own artwork.

### J2. What proves that no public page changed (each stage's pull request)

1. **The build output** lists every public route as static (○), as today. `ensureStatic` stays.
2. **Route sizes**, `main` against the branch (the Stage 0 script), for every public route: JS, CSS and HTML in gzip.
   - Stages 2–5 and 7 must show **identical** numbers: admin code and styles never reach a public page.
   - Stage 1 shows only the footer change (a few hundred bytes of HTML).
   - Stage 6 shows only the beacon: **≤ 0.5 KB JS** on every page.
3. **Lighthouse CI** on all 18 public routes (both shards) plus the photos job, median of 3 runs, unchanged budget. The table goes in the pull request, with the per-run LCP log.
4. **`tests/e2e/admin-scope.spec.ts`** (existing): no admin file, style or script on a public page.
5. **`tests/e2e/public-csp.spec.ts`** (existing): the public CSP is byte-for-byte the same, with zero violations. `/v` needs no change because `connect-src 'self'` covers it.
6. **New for Stage 6:**
   - the beacon sends nothing before the `load` event and nothing from an automated browser;
   - the page makes no other new request;
   - no cookie and no `localStorage` / `sessionStorage` key appear;
   - TBT on every route is within 10 ms of `main`'s median.
7. **New for Stage 1:** the footer logo on every route at 375 and 1440:
   - present, with its `alt`;
   - lazy;
   - not loaded until scrolled into view;
   - its box size equals its rendered size (no shift);
   - its file is ≤ 10 KB at both widths.

---

## K. Today's data

All in the Stage 2 and 3 migrations, without deleting anything.

| Today | What happens |
|---|---|
| **The one staff account** | Becomes the first **owner**: the earliest `staff` row gets `role = 'owner'`. Its name is copied into `people`. Any later rows (there are none) stay staff. You confirm the account before the push (N). |
| **The 7 test leads** | Kept as they are. They get no person, no follow-up and no outcome. A lead already `closed` gets outcome **"not recorded (closed before v2)"**: a fourth value used only for these, which the screens never offer. I do not invent an outcome. They are useful for trying the new screens live. Before launch, the owner can delete them with the new delete (logged, with a reason), or keep them. |
| **The existing audit rows** | Untouched: same ids, times, people and actions. Their actions keep their meaning. `note_changed` stays readable in history as "Note edited (before v2)". Their person shows by name through `people`. |
| **The single staff note** | Copied into `lead_notes` as the first entry of its lead's timeline. Its author and time come from the newest `note_changed` log row for that lead (who last saved it, and when). It is marked "carried over from the single note (before v2)". If there is no such row, it is marked "author unknown". The `staff_note` column is then read-only (no grant). It is dropped in Stage 8, after you confirm in the admin that the note is in the timeline. |
| `docs/runbooks/lost-phone.md` | Rewritten in Stage 5: the Team page's "Reset authenticator" first, the SQL as the fallback when no owner can sign in. |

---

## L. My improvements

None of these is in the plan above. Each needs your **yes** or **no**.

| # | Change | Why it is better | Cost |
|---|---|---|---|
| **L1** | **A tamper-evident log.** *(Agreed with changes: see "Agreed on 2026-12-10".)* Each log row and note stores a hash of its own content plus the previous row's hash (a chain). The owner's Audit log page shows "Record intact ✓" after checking the chain. Once a day the current chain head is emailed to the owner's address (Resend, already in use). | Inside one database, the superuser (the Supabase dashboard) can always drop a trigger and edit rows (C3). With a chain, any such edit breaks the chain from that row on and shows at once, and the emailed heads prove what the log said on each day. This is what makes "nobody, the owner included" true in practice, not only in the app. | About 1.5 days. One small extra write per log row (microseconds). A daily scheduled job (Vercel Schedules) and one email a day. |
| **L2** | **A fresh code before dangerous owner actions:** export, delete, team changes, MFA policy. A 6-digit code entered within the last 5 minutes. | A stolen or unattended owner session (8 hours long) could otherwise export every lead or remove people. Banks and tax software do the same. | About 1 day. One extra step for the owner on those actions. |
| **L3** | **Idle sign-out after 30 minutes** without activity (a warning at 28). *(Agreed as 60 minutes, warning at 58.)* | Office computers are shared and left unlocked. The FTC Safeguards Rule expects access controls. 8 hours of an open session on a front-desk PC is the biggest practical risk. | About 0.5 day. Supabase also offers a server-side "inactivity timeout" on Pro, which could back it up. |
| **L4** | **Export asks for a short reason too**, logged like the delete reason. | Every export is a copy of every client's contact details leaving the system. A reason in the log is what a WISP review or an incident check needs. | About 2 hours. |
| **L5** | **"Time to first contact"** on the dashboard: the median business hours from received to the first contact entry, this week vs last week. | It is the number that most predicts whether a lead becomes a client, and the data is already there (contact log). | About 0.5 day. |
| **L6** | **Follow-up from the contact buttons:** after "No answer" or "Left a voicemail", offer "Follow up next business day" in one click. | Most follow-ups are exactly that. It saves a date picker on every missed call. | About 2 hours. |
| **L7** | **Keep the secret key out of the visitor counter.** *(Goal agreed; method replaced: see "Agreed on 2026-12-10" and G2.)* A separate database login role that can only run `record_visit`, used by `/v` through a direct Postgres connection string (its own environment variable). | `/v` runs on every page view of every visitor, far more often than any other server code. With the secret key there, a bug in that path would risk the key that equals the owner's account (D). With its own role, a leak can only add visit counts. | About 0.5 day. Adds a small server-only dependency (the `postgres` client, small, server-only, never sent to browsers). The owner sets the role's password once in the SQL editor and adds the variable in Vercel. |
| **L8** | **Unique visitors** instead of visits: a SHA-256 of (a salt that changes every day and is never stored + IP + browser string), kept only for the current day to count distinct values, then thrown away. | "How many people" becomes a true count of people per day, like Plausible and Fathom do, still with no cookie and no stored IP. | About 0.5 day. The Privacy Policy paragraph must mention it. Some may consider a daily hash "pseudonymous data", so it is a privacy choice for the firm. |
| **L9** | **Firm holidays** in `content/site.json` (a list of dates), used by "New for more than one business day" and "Due today". | During tax season the firm may be closed on holidays. Without the list, the dashboard flags leads as late on days nobody was working. | About 2 hours, plus the firm keeping the list. |
| **L10** | **The audit log as CSV** for the owner (filtered, logged). | An incident review, an insurer or a WISP check needs the log outside the screen. Today it would take the SQL editor. | About 2 hours. |
| **L11** | **A "no authenticator" warning on the Team page** and a weekly banner for staff without one, while the policy is Optional. | It keeps the choice visible, so Optional does not silently become "nobody uses MFA". | About 2 hours. |

---

## M. Risks

| Risk | Guard |
|---|---|
| Supabase refuses triggers on `auth.mfa_factors` / `auth.users` | Proven on the Supabase image on day 1 of Stage 2. The fallback is in C2. I tell you which before merging. |
| PGlite behaves differently from real Supabase (time zones, the `auth` schema) | Every database test also runs on the real image in CI (the `database` job). The shim gains only what the image has. A difference is fixed in the shim, never by changing a rule. |
| A migration pushed while the old app is live breaks it | Expand first, contract in Stage 8. Each migration is tested against the previous stage's e2e suite too. You push the migration, then merge the stage's pull request the same hour. |
| The owner locks themselves out (resets their own authenticator, or demotes the last owner) | The last-owner trigger. Resetting your own authenticator leads to set-up at the next sign-in, not to a lockout, because the password still works. The SQL runbook stays as the last resort. |
| The secret key's reach grows | Only `auth-admin.ts` and the existing store use it. Enforced by lint and the guard test (D). L7 removes it from `/v`. |
| The visitor endpoint is flooded (function cost on Hobby) | `/v` is a `GET` (correction 1), so the POST rule does not cover it. On Hobby: the checks in G4, a 204 before the write, and the bounded table (a flood can inflate counts, not fill the database or block a form). On Pro: the separate "Visit counter" rule (G5), whose refused requests are not billed. |
| **Busy office staff hit the 20-POSTs-per-minute rule** (every admin click is a POST, and the whole office shares one IP) | Bulk changes are one request. On Pro, I recommend splitting "Admin work POSTs" (`/admin/*`, 120 per minute per IP) from the public "Other POSTs" (N-D11). On Hobby, measure first (the firewall log mode shows it). |
| The beacon slows a public page | After idle, `sendBeacon`, ≤ 0.5 KB. Proved per route (J2). |
| Admin CSS or JS leaks into public pages | `admin-scope.spec.ts`, plus route sizes identical in stages 2–5 and 7. |
| Personal data in a delete reason | A length limit, a warning on screen, and the field is never shown to staff. It still lands in the log, so the firm's rule is: no names in reasons. |
| Two people change the same lead at once | Each change is its own transaction, logged with its own time. The lead page shows "Changed by X a moment ago" when its data is older than the newest history row, and reloads on the next action. |
| Charts unreadable for screen-reader users | Data tables under each chart; axe on every admin page in CI (existing `admin-a11y.spec.ts`, extended). |
| Scope is large | Eight separate pull requests, each usable alone. If time runs short, the order (roles → leads → delete/export → team → visitors → dashboard) means the daily work ships first. |
| The test suite gets slow | The e2e stand-in runs on PGlite in-process (Stage 0), so no new service is needed in CI. The admin specs run in parallel with `--workers=2`. |

---

## N. Owner steps and decisions

### N1. Your steps, per stage

| Stage | Before merge | After merge (live test) |
|---|---|---|
| 0 | Review only | — |
| 1 | Commit the logo yourself, or approve that I commit the trimmed copy (N-D2) | Look at the footer on a phone and a computer |
| 2 | `npx supabase db push --remote --dry-run` (must list only the new file), then `npx supabase db push --remote`; then `npx supabase gen types --lang=typescript --remote > src/lib/supabase/database.types.ts`. Confirm which account becomes owner. | Sign in: see the side menu, your role "Owner", Audit log and My activity. Try the SQL editor: `update audit_log set action = 'x'` must fail. |
| 3 | Push as above | Assign a test lead, log a call, add a note, set a follow-up, close one with an outcome. Check the old note is in the timeline. |
| 4 | Push | Export (owner works); delete one test lead with a reason; check the log row has no personal data. |
| 5 | Push. In Supabase → Authentication → Emails, keep the "Invite user" template (unchanged). No new dashboard setting. | Invite a test person to a second email you own; set their role; reset their authenticator; remove them (banned in Authentication → Users); restore them. Switch the MFA policy to Optional and back (both logged). |
| 6 | Push. The firm approves the Privacy Policy paragraph (G6) before `visit_counter` is turned on. On Pro: add the "Visit counter" firewall rule (G5). (L7: create the role's password and the Vercel variable.) | Open a few pages from a phone (not from automation); the Visitors page shows them the next minute. |
| 7 | Push | Check the dashboard numbers against the Leads table. |
| 8 | Push both Stage 8 migrations (the contract checks the notes itself and stops if one is missing). Then `CRON_SECRET`, `CHAIN_HEAD_EMAIL` and the token's SHA-256 (`docs/runbooks/daily-job.md`) | Run the daily job once by hand; on a Monday, compare the email with "Compare a fingerprint" |

### N2. Decisions I need from you

| # | Decision | My recommendation |
|---|---|---|
| **N-D1** | The existing tests for staff export and staff audit reading are kept with the same assertions **run as an owner**, new tests prove staff are refused, and `/admin` becomes the Dashboard (the list moves to `/admin/leads`; the tests follow it). Is that acceptable as "existing tests stay as they are"? | Yes. The alternative (staff keep export and log) contradicts your roles. |
| **N-D2** | Footer logo: commit a trimmed copy (transparent margin removed, nothing else changed) as `shafiq-hasan-cpa-logo-white.png`, and keep your original out of git? Or should the firm send a tightly cropped file? | Trimmed copy, made by script, checked side by side. |
| **N-D3** | "New for more than one business day" = **8 office hours** after the lead arrived (Mon–Fri 9–5 Central; a lead at Friday 4 pm is late from Monday 4 pm)? | Yes (plus L9 if the firm wants holidays). |
| **N-D4** | "Against the week before": the cards count the **last 7 days against the 7 days before**. New = received; Contacted, Booked, Closed and Spam = leads that *moved into* that status in the period (from the log); total = received. "Booked this week" = moved to Booked since Monday 00:00 Central. | Yes. A rolling 7 days compares like with like on any weekday. |
| **N-D5** | When a lead is deleted, its notes go with it (they are the client's personal data); the log keeps the count. Notes on a lead that exists can never be deleted. | Yes. |
| **N-D6** | Leads closed before v2 get the outcome "not recorded (closed before v2)", which is never offered for new closings. | Yes. I must not invent an outcome. |
| **N-D7** | One pull request per stage (8 PRs) instead of one large one. | Yes. Each can be tested live and rolled back alone. |
| **N-D8** | Staff who open an owner-only address get the admin's "not found" page (as if it did not exist), not "owner only". | Not-found. It reveals nothing and needs no extra text. |
| **N-D9** | Bulk actions and delete: at most 30 leads per request (one page at the largest size). | Yes. |
| **N-D10** | The visitor counter goes live only after the firm's Privacy Policy paragraph (G6). Until then it is built and tested but `off`. | Yes. |
| **N-D11** | At the move to Pro: add the firewall rules "Admin work POSTs" (120/min) and "Visit counter" (`/v`, 30/min) beside the planned two, if the plan allows that many rate-limit rules (checked in the dashboard); otherwise fold `/v` into "Other POSTs". | Yes, once the log mode shows real numbers. |
| **N-D12** | The improvements L1–L11: yes or no each. | Yes to L1, L2, L3, L4, L7, L9, L11. Your call on L5, L6, L8, L10. |
| **N-D13** | Which account is the first owner: the one staff account today. Please confirm its name as it should appear in the history. | — |

---

*Nothing in this plan changes wording on public pages, the Lighthouse budget, the public CSP, or `ensureStatic`. Every admin text goes into `content/admin.json` for the firm's review.*

---

## O. Closing (Stage 8, 2026-12-13)

### O1. What was built

| Stage | Pull request | What the firm has now |
|---|---|---|
| 0 | test bed (#13) | The e2e stand-in runs the real migrations in PGlite; the secret-key guard; the route-size script |
| 1 | footer logo (#14) | The white logo in the footer; the Later list |
| 2 | roles and the record (#15) | Owner and staff; names kept in `people`; the add-only, hash-chained Audit log; the last-owner rule; the side menu; My activity |
| 3 | leads (#18) | Person, follow-up, outcome, the notes and contact log (chained), "contacted us before", search, filters, views, sorting, page sizes, bulk changes |
| 4 | delete and export (#19) | The owner's delete and export with a reason and a fresh code; the Audit log file |
| 5 | team and settings (#21) | Invite, role, remove, restore, reset an authenticator; password and own authenticator; the firm's sign-in rule; idle sign-out; the secret key in one module |
| 6 | visitors (#23) | The cookie-free visit counter (off until the firm turns it on) and the Visitors page |
| 7 | dashboard (#24, #25, #26) | The Dashboard: cards, needs attention, the charts, per person, time to first contact, recent leads |
| 8 | contract and docs | The daily job (old visitor codes deleted every morning; the Monday record email); "Compare a fingerprint" on the Audit log; the Phase 5 functions and `leads.staff_note` retired; the runbooks and the docs |

Every rule in C is proved by `tests/db/` as each role, on PGlite and on the Supabase image; every screen by the e2e suite at 375 and 1440 in Chromium and WebKit; and every public page is still static, with its route sizes unchanged from Stage 0 (the counter "on" build adds only the beacon, J2).

### O2. What changed from the plan

- **L1, the chain-head email:** weekly on Monday (agreed on 2026-12-10), not daily. It holds the newest entry number and fingerprint of **both** chains (the log and the notes), and the Audit log page gained "Compare a fingerprint" (`admin_chain_entry`, owner only, logged as `view_audit`) so the owner can check a number from the email; the plan had only the head.
- **One daily job, not a weekly one.** The same job deletes the visitor codes and salts of earlier days every morning (owner's answer to the Stage 6 question), so the Privacy Policy can state a fixed limit: deleted by 9 am Central the next day.
- **Vercel Cron, not Vercel Schedules.** The plan named Schedules (L1); the owner asked for Vercel Cron (Hobby: once a day, within the hour). `vercel.json` → `crons`, 13:00 UTC. A move to Schedules is on the Later list.
- **How the job is protected:** the app never reads `CRON_SECRET`. It passes Vercel's bearer token to the database, which keeps the token's SHA-256 (`private.job_token`), as `record_visit` does with `VISIT_TOKEN` (L7's method). The job uses the publishable key, never the secret key; its functions belong to a new role, `daily_job`, with rights on the visit codes, salts and its own two tables only.
- **One email even if the job runs twice:** a "sent" row per Monday in the database, and Resend's idempotency key (`chain-heads-<day>`) for a run that sent but could not mark.
- **Retiring `staff_note`:** the plan said "after you confirm the notes migrated". The contract migration checks it itself: every non-empty note must have its `carried_over` note with the same text, or it stops and changes nothing. The owner's export keeps its `staff_note` column, filled from that carried-over note, so the CSV file is unchanged.
- **Dropped in the contract:** `admin_list_leads`, `admin_get_lead`, `admin_update_lead`, `admin_whoami`, `admin_audit`, `admin_export_leads` (each replaced in Stages 3–5; none is called by the app). Every other function is kept: each one is called by `src`, by `/v` or the daily job, or by a kept function or trigger (the list is in the Stage 8 pull request).
- **Tests in two states:** the tests of the dropped functions stay unchanged and run on the database without the contract (`DB_STAGE=before-contract`, locally and in CI); the contract runs on rows like the live database in both of its cases.
- **L9 holidays:** built (Stage 7), with `business.holidays` empty until the firm sends its closed days.

### O3. What waits for launch

- **The owner pushes** the two Stage 8 migrations (`npx supabase db push --remote --dry-run`, then without), sets `CRON_SECRET` and `CHAIN_HEAD_EMAIL` in Vercel and stores the token's SHA-256 (`docs/runbooks/daily-job.md`).
- **The visit counter** stays off until the firm approves its Privacy Policy paragraph (`docs/runbooks/visit-counter-on.md`); then `VISIT_TOKEN`, its SHA-256, and `analytics.visit_counter: "on"`.
- **The firm's closed days** (`business.holidays`).
- **At the move to Pro:** the firewall rules (G5, N-D11), daily backups (`docs/runbooks/restoring.md`), and Supabase's leaked-password protection (launch checklist).
- **The firm's documents:** the Privacy Policy paragraph, the WISP entries for Vercel, Supabase, Resend and Cloudflare, and the review of every admin text in `content/admin.json`.
- **Later, not now:** `docs/10-OPEN-ITEMS.md` → "Admin v2: later, not now".

---

## P. After v2

Items of "Admin v2: later" (`docs/10-OPEN-ITEMS.md`), each its own pull request, merged in order. P1 to P3 were built on 2026-12-14; P4 (the automatic deletion of leads, once the firm gave its retention period, D54) on 2026-12-15. Not built: staff export (it changes an owner-only rule).

### P1. Lead numbers in the Monday email (branch `after-v2-weekly-numbers`)

Decided (owner, 2026-12-14): no new email and no new recipient. The Monday record email of the daily job gains a short part, "Leads last week". On other days nothing changes.

- **Database** (`20261213230218_after_v2_weekly_numbers.sql`, expand only):
  - `private.weekly_lead_numbers(day, new_before)`: postgres-owned, security definer, counts only. Received last week (Monday 00:00 to Sunday 24:00 Central of the week before; spam not counted, as the "All leads" card); of those still New; New for more than one business day (status New and received before the cutoff, as the Dashboard); follow-ups overdue (a date before today, not closed or spam, as the Leads list and the Dashboard); no person (not closed or spam, as "Unassigned").
  - `private.daily_job_numbers_for(day, new_before)`, owned by `daily_job`: null unless the day is a Monday whose email has not gone out; the cutoff must be within the last 61 days and not in the future (22023).
  - `public.daily_job_lead_numbers(token, new_before)`, owned by `daily_job`, executable by `anon` only: the same token check as `run_daily_job` (`private.job_token_ok`, unchanged); today is the database's own Central date.
  - The job's role gets no right on any table: only `execute` on the one counting function.
- **App:** `src/lib/jobs/daily.ts` asks for the numbers only when `run_daily_job` says the email is due, with the office-time cutoff computed as for the Dashboard (C11: `officeTimeBefore`, 8 office hours, the firm's hours and closed days). The email puts "Leads last week" after the fingerprints. If the numbers cannot be read, the email still goes with one line saying so, and the failure is logged with a code: the fingerprints come first. Every word is in `content/admin.json` → `chain_email`.
- **Screens:** none.
- **Tests:** database (`tests/db/daily-job.test.ts`): the counts on a seeded week with each definition at its edge (Sunday 23:59 Central, spam, the week before, a lead after the cutoff), numbers only, nothing written; null on the other six days and once the day is marked; the cutoff bounds; refused without the token and for every other role; the job's role has no right on leads or notes. The function lists in `access.test.ts` and `contract.test.ts` widen by one. Unit (`tests/unit/jobs/daily.test.ts`): the call (publishable key, token, cutoff), the email's part, and the five ways the numbers can fail.
- **Owner steps:** push the migration (`npx supabase db push`), then check in the SQL Editor:
  ```sql
  select has_function_privilege('anon', 'public.daily_job_lead_numbers(text, timestamptz)', 'execute') as anon_runs,
         has_function_privilege('authenticated', 'public.daily_job_lead_numbers(text, timestamptz)', 'execute') as staff_runs,
         has_table_privilege('daily_job', 'public.leads', 'select') as job_reads_leads,
         pg_get_userbyid(p.proowner) as owner
  from pg_proc p where p.oid = 'public.daily_job_lead_numbers(text, timestamptz)'::regprocedure;
  ```
  Expected: one row, `true | false | false | daily_job`. The next Monday's email then has "Leads last week".

### P2. Note templates (branch `after-v2-note-templates`)

Decided (owner, 2026-12-14): the owner adds, changes and removes templates in Settings. Each has a title (at most 60 characters) and a text (at most 500); at most 20; the list starts empty. Only the owner, signed in with the second factor, edits the list; no fresh code is needed. Every member can read it. A member picks a template where they write a note or log a contact: it fills the box, can be changed, and is saved as an ordinary note with no link back to the template. Removing or changing a template changes no note. Each change is logged with new actions holding the template id only. Settings shows one line telling the owner not to put client details in a template.

- **Database** (`20261213233606_after_v2_note_templates.sql`, expand only):
  - `public.note_templates` (id, seq, title, body, created_at, updated_at): RLS on, no right for any API role. Checks on the columns as well as in the functions.
  - `public.settings_note_templates()`: every member the sign-in rule lets in (`is_staff_mfa`); not logged (a template holds no client information).
  - `public.settings_add_template`, `settings_change_template`, `settings_remove_template`: the owner at aal2 (`is_owner_mfa`, no fresh code). Text tidied as a note's (line endings, blank ends); 22023 for a wrong title or text, AD014 at 20 (counted under a table lock, so two owners at once cannot pass 20), P0002 for an unknown id. The same text again changes and logs nothing.
  - New log actions `template_added`, `template_changed`, `template_removed`, with `{template: id}` only (the action list is replaced whole, with every earlier action).
  - All four functions are owned by `firm_admin`; RLS still applies inside them (members read, the owner at aal2 writes). `firm_admin` still has no right on leads or notes. `lead_notes` gets no column: nothing links a note to a template.
- **Screens:**
  - Settings, for owners only: "Note templates" after the sign-in rule, with the no-client-details line, the count, each template with "Change or remove" (a disclosure holding the change form and the remove button), and "Add a template" (or "The list is full" at 20). The existing settings form styles: labels, hints, counters, errors announced with the focus on the field.
  - A lead's page: "Start from a template" above the contact note and the new note, a list and a "Use" button. Use puts the text into the box (it replaces what was there) and moves the focus there; the contact note is one line, so line breaks become spaces. The list sends nothing with the form. No templates, or a list that cannot be read: no picker, and the rest of the page is unchanged.
  - Every text in `content/admin.json` (`settings.templates`, `settings.done`, `lead.template`, `actions`).
- **Tests:** database (`tests/db/note-templates.test.ts`): who reads (members under each rule) and who changes (the owner at aal2 only, with an hour-old code); each change logged with the id only; the limits and the tidying; 20 and then one more after a removal; a note made from a template unchanged after the template changes and goes; owners and rights. Unit (`tests/unit/admin/templates.test.ts`): the limits, the list as read, the actions' checks and the database's answers. End-to-end (`tests/e2e/admin-templates.spec.ts`, every browser and width): the owner adds one by keyboard and changes it, an empty title is refused with the focus on it, the Audit log has no title or text; a team member uses it by keyboard in both boxes, changes it and saves; the owner removes it and the note stays. Function and table lists in `access.test.ts` and `contract.test.ts` widen.
- **Owner steps:** push the migration (`npx supabase db push`), then check in the SQL Editor:
  ```sql
  select (select count(*) from public.note_templates) as templates,
         (select relrowsecurity from pg_class where oid = 'public.note_templates'::regclass) as rls,
         has_table_privilege('authenticated', 'public.note_templates', 'select') as staff_reads_table,
         has_function_privilege('authenticated', 'public.settings_note_templates()', 'execute') as staff_runs_list,
         (select string_agg(distinct pg_get_userbyid(p.proowner), ',') from pg_proc p
           where p.proname in ('settings_note_templates', 'settings_add_template', 'settings_change_template', 'settings_remove_template')) as owner;
  ```
  Expected: one row, `0 | true | false | true | firm_admin`.

### P3. An email when a member gives leads to another person (branch `after-v2-assignment-email`)

Decided (owner, 2026-12-14): one email per action; nothing for "I'll take it" or when a lead is set to nobody. The email holds no lead personal data: only how many leads, by whom (the name the admin already shows), and a link (the lead's page for one lead, "My leads" for several). Subject and text in `content/admin.json`. Sent through Resend from `LEADS_FROM_EMAIL`, on the server only, to the person's sign-in address, which the server gets through the assignment's own database path; it never goes to the browser, and the secret key is not used. At most one email per person in 10 minutes, decided by the database. The assignment never fails because of the email; if the email fails, the screen says so in one line. Tests never reach Resend.

- **Database** (`20261214003214_after_v2_assignment_email.sql`, expand only):
  - `public.admin_assign_notify` and `public.admin_bulk_notify`, owned by `lead_admin`: they call `admin_assign` and `admin_bulk` (so the checks, the lock, the log rows and the count are exactly theirs) and answer `{n, notice}`. The app calls these; the old two stay for the app that is live during the push (a later contract may drop them).
  - `private.assign_notice`, postgres-owned because it reads `auth.users.email`; only `lead_admin` may run it, and it checks the caller itself (the sign-in rule). A notice only when at least one lead was newly given to a current member other than the caller; the count is the leads that changed; the lead id only when it is one.
  - `private.assign_email_sent` (person, sent_at): the 10 minutes. The row's time changes only when 10 minutes have passed (`on conflict … where`), so two assignments at once yield one notice. The time is taken when the notice is given, before the email is sent: a failed email still counts (the safer side: never two emails in 10 minutes).
- **App:** `assignAction` and `bulkAction` call the new functions (until the migration is pushed, PostgREST answers PGRST202 and they use `admin_assign` / `admin_bulk` as before, with no email), then `src/lib/admin/assign-email.ts` (server-only) sends the email with the Resend key and `LEADS_FROM_EMAIL`, read by name. The link uses the address the member is signed in at when it passes the admin's origin check and is one of the site's own hosts (`content/site.json`'s domain with and without `www.`, and the production host Vercel sets in `VERCEL_PROJECT_PRODUCTION_URL`); any other host, or none, gives the address in `content/site.json`. Known limit: a member who calls the function directly can read the address it returns (accepted, `docs/06-SECURITY.md` → "The assignment email"). A failed or unconfigured send logs a code and adds `mail=failed` to the page address; the lead page and the Leads list then show one line (`lead.mail_failed`, `leads.bulk.mail_failed`) in the existing notice box, marked as a warning.
- **Screens:** no new control; one possible line after saving.
- **Tests:** database (`tests/db/assignment-email.test.ts`): the notice for one and several leads, none for yourself, nobody, leads already theirs or a status-only change; the 10 minutes (9 minutes none, 10 one, another person not held back); the old refusals kept; owners and rights. Unit (`tests/unit/admin/assign-email.test.ts`): the notice as read, the words (no address or lead detail, one-line name), the link's host (accepted, not accepted, none), one email per action, the failures (refused, thrown, not configured) with codes only; `lead-action.test.ts` follows the new functions. End-to-end (`tests/e2e/admin-assign-email.spec.ts`, every browser and width, a person and a lead of its own each, Lead21 to Lead24; each save waited for): one email to the sign-in address in the Resend stand-in, none again within 10 minutes, none for "I'll take it".
- **Owner steps:** push the migration (`npx supabase db push`), then check in the SQL Editor:
  ```sql
  select string_agg(pg_get_userbyid(p.proowner) || ':' || p.proname, ',' order by p.proname) as owners,
         has_function_privilege('authenticated', 'private.assign_notice(uuid, integer, uuid)', 'execute') as staff_runs_helper,
         has_function_privilege('lead_admin', 'private.assign_notice(uuid, integer, uuid)', 'execute') as lead_admin_runs_helper,
         has_table_privilege('authenticated', 'private.assign_email_sent', 'select') as staff_reads_times
  from pg_proc p where p.proname in ('admin_assign_notify', 'admin_bulk_notify', 'assign_notice');
  ```
  Expected: one row, `lead_admin:admin_assign_notify,lead_admin:admin_bulk_notify,postgres:assign_notice | false | true | false`.

### P4. Leads deleted after the retention period (branch `after-v2-retention`)

Decided (owner, 2026-12-15; the firm keeps a form request for 1 year, D54):

- **Off by default.** Nothing is ever deleted automatically until an owner turns the rule on. That is the state after the migration.
- **The setting.** "Keep form requests for": off, 12, 24 or 36 months. A firm setting in Settings, for owners only, changed only with a fresh 6-digit code (from the last 5 minutes, as for the sign-in rule). Every change is logged with the old and the new value.
- **What is deleted.** When the rule is on, every lead received more than that many months ago is deleted, whatever its status. "Received" means the received date in Central time.
- **Who runs it.** The daily job, once a day, through its own token path, at most 200 leads per run. The job's role gets only the right to run the one function.
- **How it is deleted.** The same way as an owner's manual delete:
  - the notes are handled the same way;
  - the log row is the same kind, with no personal data, reason "retention" and no person as the actor.
  - Both chains stay intact, and "Check the record" still passes.
- **Timing.** Never on the day the rule is turned on or changed. The first deletion is in the first daily run on a later Central date.
- **What owners see.** Settings shows how many leads the next run would delete, and the received date of the oldest lead.
- **Monday email.** While the rule is on, it gains one line: how many leads the rule will delete in the coming week (a number only).
- **Dashboard.** Numbers for past periods will fall. Said here and in the admin guide; not hidden.
- **Privacy Policy.** Not changed. The question goes to `docs/firm/open-questions.md`.

Choices made here (not in the decision above), each the safer reading:

- **At most 200 a day.** The cap is per Central day as well as per run: a second run on the same day deletes nothing more. Running the job twice by hand therefore never deletes 400. This follows the daily job's rule that a second run the same day changes nothing.
- **"More than that many months ago".** For a run on Central date D with M months, a lead is deleted when its received date (Central) is before D minus M months (`(D - M months)::date`, month ends clamped by Postgres).
  - Example: on 2027-12-16 with 12 months, a lead received 2026-12-15 (23:59 Central) is deleted; one received 2026-12-16 (00:00 Central) is kept.
  - Oldest first: by received time, then id.
- **"The next run".** The next daily run that may delete:
  - today, if no run has deleted yet today and the rule was not changed today;
  - otherwise tomorrow.
  - The number shown is what that run would delete under today's setting, at most 200.
- **"The coming week" in the Monday email.** The seven daily runs after the Monday's own run (Tuesday to the next Monday), counted with the 200-a-day cap. It assumes the setting stays as it is; the email says so.
- **No tick box.** Unlike the sign-in rule, there is no warning to tick: the fresh code is the deliberate step. The form explains what happens: leads are deleted for good, the first deletion is the day after, the Dashboard's past numbers fall.
- **If the numbers cannot be read**, the Monday email has one line saying so, as "Leads last week" does.
- **The Audit log** shows a retention delete as:
  - person: "The retention rule" (the row's person is empty);
  - detail: "{form}, received {date}. Reason: the firm's retention rule".

**Database** (`20261215111104_after_v2_retention.sql`, expand only):

- `public.firm_settings` gains two columns, both null after the migration:
  - `retention_months` (null = off, or 12, 24 or 36, checked);
  - `retention_changed_on` (the Central date of the last change).
- The settings trigger (`private.log_settings_change`) also logs `retention_changed` with `{from, to}` (months, or null for off). The action list is replaced whole, with every earlier action.
- `private.retention_run` (day, deleted, run_at): one row per Central day on which the rule ran. RLS on, no right for any API role.
- `private.retention_cutoff(day, months)`: the instant before which a lead is deleted (00:00 Central on `day - months`).
- `private.retention_ahead(from_day, days)`, postgres-owned: a count only. It gives how many leads the runs of those days would delete, with the cap and the day-of-change rule, under today's setting.
- `private.retention_run_for(day)`, postgres-owned, security definer:
  - It reads the setting and returns `{on, deleted, week}` (counts only).
  - Off, a day not after the last change, or a day that has already run: it deletes nothing.
  - Otherwise it takes the oldest leads received before the cutoff, at most 200, locked. It deletes them with `app.delete_reason = 'retention'` set for the transaction, so the existing lead trigger writes the usual `deleted` row:
    - the person is empty (the job has no user);
    - the detail holds the form, the received time, the reason "retention" and the number of notes;
    - the notes go by the cascade, and their places stay in the notes' chain (`lead_note_gone`).
  - It then records the day and returns the coming week (`retention_ahead` from day + 1, 7 days).
  - The tests pass their own day, as for `daily_job_for`.
- `public.daily_job_retention(token)`, owned by `daily_job`, executable by `anon` only. It makes the same token check as `run_daily_job` (`private.job_token_ok`, unchanged), and today is the database's own Central date. `daily_job` gets `execute` on `private.retention_run_for(date)` and no right on any table.
- `public.settings_set_retention(months)`, owned by `firm_admin`. It needs an owner with a fresh code (`private.require_owner_fresh_code`); otherwise 42501 or AD001. A value other than null, 12, 24 or 36 is 22023. The same value again changes and logs nothing. A change sets `retention_changed_on` to today (Central). `firm_admin` gets update on the two columns only.
- `public.settings_retention()`, owned by `firm_admin`, for an owner at aal2 (`is_owner_mfa`). It returns `{months, changed_on, next_day, next_run, oldest_received}` through a postgres-owned counting function (`private.retention_preview`). `firm_admin` still has no right on leads. Not logged: a setting's state holds no client information, like the templates' list.

**App:**

- `src/lib/jobs/daily.ts` calls `daily_job_retention` first, then `run_daily_job`, so a Monday's emailed fingerprints already include that day's deletions.
  - A refused token is refused as before.
  - PostgREST's 404 (the migration not pushed yet) skips the rule quietly, with one log code.
  - Any other failure is logged with a code. The rest of the job still runs, and the job then answers 500.
- On a Monday, while the rule is on, the email gains the line; if the rule's numbers could not be read, one line says so.
- `src/actions/settings.ts`: `retentionAction`, with the origin check, an owner at aal2, the value and the code (as `policyAction`), then `settings_set_retention`. Success reloads with `?done=retention`.

**Screens:**

- Settings, for owners only: "Keep form requests", after the sign-in rule. It shows:
  - the rule in effect;
  - the next run's number and the oldest lead's received date (or one line when they cannot be read);
  - the four choices as radio buttons, the explanation ("What happens"), the code field when the last code is older than 5 minutes, and "Save the rule".
- The existing settings form styles. Every text is in `content/admin.json` (`settings.retention`, `settings.done.retention`, `actions.retention_changed`, `audit.retention_*`, `chain_email.retention_*`).
- The Audit log: the retention delete and the setting change, described as above.

**Tests:**

- Database (`tests/db/retention.test.ts`, PGlite and the Supabase image):
  - off deletes nothing, even with old leads;
  - the boundary day in Central time (23:59 and 00:00, and a UTC time on the other side of midnight);
  - 250 old leads: 200 the first day, 50 the next, and nothing more on a second run the same day;
  - the day-of-change rule (the day of the change deletes nothing; the next day does);
  - a wrong, short or missing token is refused (42501), with nothing deleted;
  - `anon` cannot run the private function, and staff and owners cannot run the public one;
  - both chains intact after a run, with notes on the deleted leads;
  - the log row: no person, the reason "retention", exactly the keys form, received_at, reason and notes, and none of the lead's name, email, phone, company or message;
  - the setting: owner only, with a fresh code, values checked, logged once with from and to, the same value not logged;
  - the preview numbers and the coming week with the cap;
  - owners and rights: the job's role has no right on leads or notes.
- Unit:
  - the email's line (on, off, unreadable);
  - the job's order and its handling of 404 and of failures;
  - the Audit log's wording;
  - the Settings action (owner at aal2, the four values, the code, refusals) and the reading of the preview (`tests/unit/admin/retention.test.ts`). The form's states on screen are covered by the e2e test.
- e2e (`tests/e2e/admin-retention.spec.ts`): an owner turns the rule on with a fresh code. The save is waited for on the `?done=retention` address and the saved message, which cannot appear before the save. Then:
  - the rule in effect reads "12 months";
  - the Audit log shows the change;
  - the rule is turned off again;
  - staff do not see the part.
  
  Each browser uses its own person with its own setting in the stand-in (as for the sign-in rule), so the four browsers never share it. `cron.spec.ts` runs unchanged: the rule is off.

**Docs:** `docs/05-DATABASE.md`, `docs/06-SECURITY.md`, `docs/runbooks/daily-job.md`, `docs/firm/admin-guide.md` (Settings, the Dashboard's falling numbers), `docs/10-OPEN-ITEMS.md`, `docs/firm/open-questions.md` (the Privacy Policy question).

**Conflicts with the repo's rules, checked before building:**

- `05-DATABASE.md` says only an owner deletes, and `daily-job.md` says the job's role touches no lead. The owner's decision above settles both: the job deletes through one function, and staff still cannot delete by any path.
- `06-SECURITY.md` says the Privacy Policy states the retention period. The decision settles it: the policy is not changed, and the question goes to the firm.
- No policy for `anon` is added (CLAUDE.md §5): `anon` may run one function, as for the daily job.

**Owner steps:** push the migration (`npx supabase db push`), then check in the SQL Editor:

```sql
select f.retention_months, f.retention_changed_on,
       has_function_privilege('anon', 'public.daily_job_retention(text)', 'execute') as anon_runs,
       has_function_privilege('authenticated', 'public.daily_job_retention(text)', 'execute') as staff_runs,
       has_function_privilege('daily_job', 'private.retention_run_for(date)', 'execute') as job_runs_delete,
       has_table_privilege('daily_job', 'public.leads', 'delete') as job_deletes_leads,
       (select pg_get_userbyid(p.proowner) from pg_proc p where p.oid = 'public.daily_job_retention(text)'::regprocedure) as owner
from public.firm_settings f;
```

Expected: one row, `null | null | true | false | true | false | daily_job`. The rule stays off until an owner turns it on in Settings.
