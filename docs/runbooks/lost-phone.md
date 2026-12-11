# Runbook · A staff member lost their authenticator phone

The admin has no recovery codes (owner decision D4). Since Stage 5 an owner resets the authenticator on the **Team** page of the admin (`/admin/team`). The SQL Editor is only the fallback for the last owner (section "If no owner can sign in"). Nobody does this on a request that came only by email or chat.

## 1. Check who is asking

Call the staff member back on the phone number the firm already has for them (not a number given in the request). If the request cannot be confirmed this way, stop.

## 2. Reset the authenticator on the Team page

1. Sign in as an owner and open **Team**.
2. In the person's row, choose **Reset authenticator** and confirm. If your last code is more than 5 minutes old, the dialog asks for a new one first.
3. Their authenticator is removed and every session of theirs ends at once, on every device. An open browser loses access on its next request.

The Audit log records it as "Reset an authenticator", with the person's name. An owner cannot reset their own authenticator here (another owner can), and the firm must keep at least one owner with an authenticator: the page says "Refused" otherwise.

## 3. If the password may be known to someone else

The lost phone may have held a saved password. To be safe, send a reset: Supabase → **Authentication → Users** → the user → **Send password recovery**. The staff member chooses a new password from the email (`/admin/auth/confirm`, then `/admin/set-password`).

## 4. The staff member sets up the new phone

They sign in with their password. Because no authenticator is set up, the admin shows the QR code and the key; they scan it with the new phone and enter the 6-digit code. Then they see the leads.

## 5. Look at the log

On the **Audit log** page, choose the person in "Person" and look at the last 14 days. Anything the staff member does not recognise (a view or an export after the phone was lost) is a possible incident: tell the firm's owner the same day, and follow the firm's written information security plan (`06-SECURITY.md` → "The firm's own duty").

## Someone leaves the firm

On the **Team** page, choose **Remove** in their row and give a short reason (no personal details). In one step:

- their access ends at once (the `staff` row and every session are removed, with the log row, in one transaction);
- then their sign-in is blocked in Supabase Auth (a ban; the account is never deleted, so the record of what they saw stays).

If the page says the sign-in could not be blocked, their access has still ended. Choose **Block sign-in** in their row to try again. If they come back later, **Restore** brings back the same account; inviting their address again does the same.

## If no owner can sign in

Only when the last owner lost their phone and no other owner exists. In the Supabase dashboard's **SQL Editor** (placeholders in CAPITALS):

```sql
-- Who it is (check the email and the name before going on).
select u.id, u.email, s.full_name, s.role
from auth.users u join public.staff s on s.user_id = u.id
where u.email = 'OWNER@EXAMPLE.COM';

-- End every session, then remove the lost authenticator. The Auth trigger logs the
-- removal ("Removed an authenticator"); the next sign-in shows the first-time set-up.
delete from auth.sessions
where user_id = (select id from auth.users where email = 'OWNER@EXAMPLE.COM');
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'OWNER@EXAMPLE.COM');
```
