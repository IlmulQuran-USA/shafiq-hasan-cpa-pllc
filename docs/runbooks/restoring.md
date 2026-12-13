# Runbook · Restoring

Two cases: a person who comes back, and the database after a loss or a damaging change.

## A. A person comes back

On **Team** (`/admin/team`), an owner chooses **Restore** in the person's row and picks the role. The same account comes back: their sign-in is unblocked, their name and history are the same as before, and the Audit log records "Restored a team member" with the role. Inviting their address again does the same.

They sign in with their password (if they forgot it, the sign-in page's "Forgot your password?" sends a link). If their authenticator was reset while they were away, the admin shows the first-time set-up.

## B. The database

The leads, notes, log, team and visit counts live in the firm's Supabase project only. The site keeps no copy, and it never stores client documents (those go through the client portal).

### Before restoring anything

1. **Do not change or delete anything by hand.** The Audit log and the notes cannot be edited from the admin; an edit in the SQL Editor breaks their chains, and that is the evidence an incident review needs.
2. In the admin, **Audit log → Check the record**. Note what it says, with the date and time. Keep the latest Monday record email(s).
3. Tell the firm's owner and IT contact, and follow the firm's written information security plan (`06-SECURITY.md` → "The firm's own duty").

### Restoring from a backup

Restores are done in the Supabase dashboard (**Database → Backups**); what is available (daily backups, point in time) depends on the project's Supabase plan. Check the plan before relying on it, and ideally test a restore once, on a copy, before it is ever needed.

A restore puts back **everything** as it was at that moment: leads that arrived after it are not in the database any more. They are still in the firm's inbox, because every lead is emailed first (`docs/05-DATABASE.md`). Re-enter them by hand from those emails only if the firm decides to; the log will show them as new.

### After a restore

1. **Audit log → Check the record**: it must say the record is complete, for the log and for the notes.
2. **Compare a fingerprint** with the newest Monday record email from **before** the backup's time: the fingerprints must be the same. Entries after the backup's time are gone; their numbers are higher than the newest entry now shown.
3. **Team**: everyone who should have access has it, nobody else. Anyone removed after the backup's time is back: remove them again.
4. Check that the migrations are all there: `npx supabase migration list --linked` (read only) must list every file in `supabase/migrations`, the same on both sides.
5. If the visit counter is on, nothing more is needed; the daily job deletes any old visitor codes the next morning.

If the record check says the record was changed, do not restore over it before the incident review has what it needs (a copy of the database, the Monday emails, the time of the check).
