# Runbook · A staff member lost their authenticator phone

The admin has no recovery codes (owner decision D4). The owner resets the second factor by hand, in the Supabase dashboard's **SQL Editor**. Placeholders are in CAPITALS. Nobody else does this, and never on a request that came only by email or chat.

## 1. Check who is asking

Call the staff member back on the phone number the firm already has for them (not a number given in the request). If the request cannot be confirmed this way, stop.

## 2. Cut off the old phone and any open session

```sql
-- Who it is (check the email and the name before going on).
select u.id, u.email, s.full_name
from auth.users u join public.staff s on s.user_id = u.id
where u.email = 'STAFF@EXAMPLE.COM';

-- End every session of this person at once. The database refuses a session as soon
-- as its row is gone (public.is_staff_mfa), so an open browser loses access too.
delete from auth.sessions
where user_id = (select id from auth.users where email = 'STAFF@EXAMPLE.COM');

-- Remove the lost authenticator. The next sign-in shows the first-time set-up.
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'STAFF@EXAMPLE.COM');
```

## 3. If the password may be known to someone else

The lost phone may have held a saved password. To be safe, send a reset: Supabase → **Authentication → Users** → the user → **Send password recovery**. The staff member chooses a new password from the email (`/admin/auth/confirm`, then `/admin/set-password`).

## 4. The staff member sets up the new phone

They sign in with their password. Because no authenticator is set up, the admin shows the QR code and the key; they scan it with the new phone and enter the 6-digit code. Then they see the leads.

## 5. Look at the log

```sql
-- What this person's account did in the last 14 days, newest first.
select at, action, lead_id, detail
from public.audit_log
where user_id = (select id from auth.users where email = 'STAFF@EXAMPLE.COM')
  and at > now() - interval '14 days'
order by at desc;
```

Anything the staff member does not recognise (a view or an export after the phone was lost) is a possible incident: tell the firm's owner the same day, and follow the firm's written information security plan (`06-SECURITY.md` → "The firm's own duty").

## Someone leaves the firm

```sql
delete from public.staff
where user_id = (select id from auth.users where email = 'STAFF@EXAMPLE.COM');
delete from auth.sessions
where user_id = (select id from auth.users where email = 'STAFF@EXAMPLE.COM');
```

Removing the `staff` row ends their access at once, even with a valid password and code. Then **ban** the user in **Authentication → Users** (do not delete): `audit_log.user_id` refers to the user, so the database refuses to delete a user who has log rows, and the record of what they saw stays. The admin shows their rows without a name.
