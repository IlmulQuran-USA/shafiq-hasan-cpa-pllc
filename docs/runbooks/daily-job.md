# Runbook · The daily job and the Monday record email

Admin v2 Stage 8 (`docs/admin-v2-plan.md` L1, G6). Vercel Cron calls `/cron/daily` once a day (`vercel.json`: `0 13 * * *`, 13:00 UTC; on the Hobby plan Vercel runs it at some minute of that hour, so between about 7 and 9 am Central time).

What it does:

- **Every day:** deletes the visitor codes and salts of earlier days (Central time). Only the day's numbers stay.
- **On Monday (Central time):** emails the newest entry number and fingerprint of the Audit log's chain and of the notes' chain to `CHAIN_HEAD_EMAIL`, through Resend. Fingerprints and numbers only: no lead data, no names, no addresses.

Running it twice on one day changes nothing the second time and sends no second email.

## How it is protected

- Vercel sends its own `CRON_SECRET` with the call (`Authorization: Bearer …`). The app never reads that variable: it passes the header to the database, which keeps only the token's **SHA-256** (`private.job_token`) and refuses any other token.
- A call without the token, or with a wrong one, gets a bare 404 Not Found (Next.js's own answer for a route handler), the same answer every time; the job does not run.
- The job uses the publishable key, never the secret key. Its database role (`daily_job`) cannot log in and can touch only the visitor codes, the salts, its token's hash and the list of days the email went out.

## Setting it up (once)

1. **Make the token on your own computer**, outside the project folder:
   ```
   node -e "const c=require('crypto'),f=require('fs'),p=require('path'),o=require('os');const t=c.randomBytes(32).toString('base64url');const file=p.join(o.homedir(),'cron-token.txt');f.writeFileSync(file,t,{mode:0o600});console.log(c.createHash('sha256').update(t,'utf8').digest('hex'))"
   ```
   It writes the token to `cron-token.txt` in your home folder and prints only its SHA-256 (64 hex characters, not secret).
2. **Vercel variables (Production):**
   - `CRON_SECRET`, from the file: Git Bash or macOS/Linux `vercel env add CRON_SECRET production < ~/cron-token.txt`; Windows `cmd /c "vercel env add CRON_SECRET production < %USERPROFILE%\cron-token.txt"`. Mark it Sensitive in the dashboard.
   - `CHAIN_HEAD_EMAIL`: the address that gets the Monday email (`vercel env add CHAIN_HEAD_EMAIL production`, then type it). Ideally an address outside this website's own systems, kept by the owner.
   - `RESEND_API_KEY` and `LEADS_FROM_EMAIL` are already set for the forms; the job uses them as they are.
3. **The SHA-256 in the database** (Supabase SQL Editor), from step 1:
   ```sql
   insert into private.job_token (token_hash)
   values (decode('<the 64 hex characters>', 'hex'))
   on conflict (id) do update set token_hash = excluded.token_hash, set_at = now();
   ```
4. Delete `cron-token.txt`, and redeploy (Vercel reads new variables at the next deployment).

## Running it once by hand

Either:

- **Vercel dashboard:** the project → **Settings → Cron Jobs** → `/cron/daily` → **Run**. Vercel sends its own secret; nothing to type.
- **Terminal** (the token never appears on screen), Git Bash or macOS/Linux:
  ```
  curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $(cat ~/cron-token.txt)" https://www.shafiqhasancpa.com/cron/daily
  ```
  (Only while you still have `cron-token.txt`; afterwards use the dashboard.)

Answers: **200** the job ran; **404** the token was refused (the variable and the stored SHA-256 do not match, or the SHA-256 is not stored yet); **500** something failed (see below). On a Monday the first successful run sends the email; any later run that day sends nothing.

## When it fails

Vercel → the project → **Logs**, filter `/cron/daily`. The job logs a short code, never a value:

| Log line | Meaning | What to do |
|---|---|---|
| `[jobs] daily job refused (http:401)` | The database does not know this token. | Redo steps 1 to 4 of the set-up. |
| `[jobs] daily job not configured (missing variable)` | `NEXT_PUBLIC_SUPABASE_URL` or the publishable key is missing. | Check the Production variables; redeploy. |
| `[jobs] daily job failed (http:5xx / timeout / network)` | Supabase did not answer. | Run it again by hand later; nothing is lost. |
| `[jobs] record email not configured (missing variable)` | `CHAIN_HEAD_EMAIL`, `RESEND_API_KEY` or `LEADS_FROM_EMAIL` is missing. A production build refuses to run without them (launch guard), so this means the variable was removed after the last build. | Set it, redeploy, run it again (same Monday). |
| `[jobs] record email failed (resend:…)` | Resend refused the email. | Check the Resend dashboard; run it again the same Monday. |
| `[jobs] record email sent, not marked (…)` | Sent, but the database did not record it. | Nothing: a second run the same day is stopped by Resend's idempotency key. |

## Changing the token

Repeat the set-up's steps 1 to 4. The old token is refused from the moment the new SHA-256 is stored, so store it right after the redeploy that carries the new `CRON_SECRET`.

## Comparing a fingerprint

In the admin, **Audit log → Check the record** must say the record is complete. Then, under **Compare a fingerprint**, enter the entry and note numbers from a Monday email: each fingerprint shown must be the same as in the email. A different fingerprint means the record was rebuilt outside the admin after that Monday: tell your IT contact the same day, and keep the emails.
