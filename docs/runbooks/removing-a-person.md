# Runbook · Removing a person from the admin

For someone who leaves the firm, or whose access must end now. Done by an owner on the admin's **Team** page (`/admin/team`); no SQL is needed. Since Stage 5 (`docs/admin-v2-plan.md` C8).

## 1. Remove them

1. Sign in as an owner and open **Team**.
2. In their row, choose **Remove**, give a short reason (no personal details, for example "Left the firm"), and confirm. If your last code is more than 5 minutes old, the dialog asks for a new one first.

In one step:

- their access ends at once: their team row and every session of theirs are removed, with the log row, in one transaction. An open browser loses access on its next request;
- then their sign-in is blocked in Supabase Auth (a ban). The account is never deleted, so their name stays on everything they did, in the Audit log and the lead histories.

If the page says the sign-in could not be blocked, their access has still ended. Choose **Block sign-in** in their row to try again.

An invitation that was never accepted is withdrawn instead: **Withdraw the invitation** in its row. The firm must keep at least one owner: the page refuses to remove the last one.

## 2. What else to do the same day

- If they knew a shared password (for example the firm's email), change it: the admin cannot do that for you.
- Leads that were theirs keep their person. The **Person** filter on **Leads** lists current team members only, so a removed person is no longer in it. Easiest: before removing them, choose them in the Person filter and give each open lead to someone else (or choose several and use the bulk change). After the removal, sort the list by **Person** to find their leads.
- On the **Audit log**, filter by the person and look at their last 14 days. Anything unexpected (an export, many views) is a possible incident: follow the firm's written information security plan (`06-SECURITY.md` → "The firm's own duty").

## 3. If they come back

On **Team**, choose **Restore** in their row: the same account comes back with the role you pick; their old history stays theirs. Inviting their address again does the same. They sign in with their password and, if their authenticator was reset, set up a new one. See `restoring.md`.

## If no owner can sign in

See `lost-phone.md` → "If no owner can sign in" (SQL Editor, last resort).
