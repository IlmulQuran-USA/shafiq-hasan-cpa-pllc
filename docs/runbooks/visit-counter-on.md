# Runbook · Turning the visit counter on

The site's own visit counter (admin v2 Stage 6, `docs/admin-v2-plan.md` G). Off means no code at all on the public pages: the beacon is not even in the build. It was turned on only after the firm had approved its Privacy Policy paragraph (step 1).

## Now: the counter is on, and stays on

**The owner's decision, 2026-12-19:** the counter is on (`content/site.json` `analytics.visit_counter` `"on"`, live since 2026-12-17) and must not be turned off by accident (`docs/01-PROJECT.md`).

- The unit test `tests/unit/visits/counter-stays-on.test.ts` ("the visit counter stays on (the owner's decision, 2026-12-19)") reads `content/site.json` and fails unless the value is `"on"`. Turning the counter off needs the owner's decision first; the test changes only in the same pull request as that decision.
- A test or CI job that needs the counter off for one case sets that in its own fixture or environment (for example `tests/unit/content/fixtures.ts`, or `counterOn("off")`), never by changing `content/site.json`.

Two things outside the code can stop the counter. Neither shows in the repository, so check both before any change in Vercel or the database:

1. **`VISIT_TOKEN` removed in Vercel.** The next production build fails (the build refuses a missing token while the counter is on), and the deployment already live keeps counting with the old token until a new build succeeds. Put the variable back (section 3) before the next deployment.
2. **`VISIT_TOKEN` changed in Vercel without its SHA-256 in `private.visit_token`.** The build passes, but the database refuses the new token, so **visits are no longer recorded**; nothing tells the visitor and the Visitors page simply stops growing. The token and its SHA-256 are always changed together: sections 2 and 3 in one sitting, then a redeploy (see "Changing the token later").

The sections below are the steps used to turn it on, kept for changing the token and for the record.

Nothing here is done in chat, in a screenshot or in the repo with a real token. Every token is made on the owner's own computer and goes straight into Vercel from a file.

## 1. The Privacy Policy paragraph (the firm writes it)

The firm adds a short paragraph to `content/pages/privacy.json`, in its own words, and approves it in writing (`"reviewed": true` is set by the firm only). The facts it can state, as built:

- The site counts visits to its pages with its own tool. It sets **no cookie** and stores **nothing on the visitor's device**.
- For each page view it records the page address, the date and the kind of site the visitor came from (for example "a search engine"). It stores **no IP address**, no browser string, no time of day and nothing that identifies a person.
- To count each person once a day, the server makes a one-way code from the date, the IP address and the browser string, keyed with a secret only the server has; the database codes it again with a random value that changes every day. These daily codes are **deleted the next morning, by 9:00 am Central time** (the daily job, which runs once a day between about 7 and 9 am Central), and earlier if someone visits after midnight Central (the first page view of a new day deletes the day before's codes). After that only the day's numbers remain.
- The visitor's country, as a count per day (Admin v3): the two-letter code Vercel gives each request (`x-vercel-ip-country`), or "Unknown". It is added to that country's numbers for the day (views, entries, people, and one for a request sent through a form) and never stored with a person, a visitor code, a request or an IP address. It is a rough count: Vercel works it out from the IP address, and a visitor's network can make it wrong.
- The numbers (page views, entries, people per day, and per country) stay in the firm's own database and are shared with no one.
- The hosting provider (Vercel) processes IP addresses briefly to deliver the site and protect it, as for any website.

If the daily job stops (see section 5), the codes still go at the first page view of the next day, but the 9 am limit is then not guaranteed: check it before relying on that sentence.

## 2. Make the token (once)

In a terminal **outside the project folder**:

```
node -e "const c=require('crypto'),f=require('fs'),p=require('path'),o=require('os');const t=c.randomBytes(32).toString('base64url');const file=p.join(o.homedir(),'visit-token.txt');f.writeFileSync(file,t,{mode:0o600});console.log(c.createHash('sha256').update(t,'utf8').digest('hex'))"
```

It writes the token to `visit-token.txt` in your home folder (no line break) and prints only its **SHA-256** (64 hex characters). The SHA-256 is not secret: it cannot be turned back into the token.

## 3. Put the token in Vercel, and its SHA-256 in the database

1. Add the Vercel variable `VISIT_TOKEN` for **Production**, read from the file so it is never shown:
   - Git Bash or macOS/Linux: `vercel env add VISIT_TOKEN production < ~/visit-token.txt`
   - Windows (PowerShell or cmd): `cmd /c "vercel env add VISIT_TOKEN production < %USERPROFILE%\visit-token.txt"`

   In the Vercel dashboard, check that the variable is marked **Sensitive**.
2. In the Supabase dashboard's SQL Editor, store the SHA-256 printed in step 2:
   ```sql
   insert into private.visit_token (token_hash)
   values (decode('<the 64 hex characters>', 'hex'))
   on conflict (id) do update set token_hash = excluded.token_hash, set_at = now();
   ```
3. Delete `visit-token.txt`.

## 4. Switch it on

1. In `content/site.json`, set `analytics.visit_counter` to `"on"` (a pull request: CI's `visits` job already tests the "on" build), merge, and let Vercel deploy.
2. On Vercel Pro only (the site stays on Hobby at launch, owner 2026-12-16: skip this step unless the project has moved to Pro): add the firewall rule "Visit counter" (`docs/admin-v2-plan.md` G5): method `GET`, path `/v`, 60 per minute per IP, deny for 1 minute.

## 5. Check it

1. From a phone (not from an automated tool), open two or three pages of the live site.
2. In the admin, open **Visitors**: today's views appear within a minute.
3. The next morning after 9 am Central, run in the SQL Editor:
   ```sql
   select (select count(*) from private.visitors_today
            where day < (now() at time zone 'America/Chicago')::date) as old_codes,
          (select count(*) from private.visit_salt
            where day < (now() at time zone 'America/Chicago')::date) as old_salts;
   ```
   Expected: `0` and `0`. If not, check Vercel → the project → **Cron Jobs** (or **Logs**, filter `/cron/daily`) for the morning's run; `docs/runbooks/daily-job.md` explains the answers.

## Changing the token later

Repeat sections 2 and 3, then redeploy (a variable change needs a new deployment). The old token is refused from the moment the new SHA-256 is stored.

## Turning it off

Only with the owner's decision first (2026-12-19, above). Then, in one pull request: set `analytics.visit_counter` back to `"off"`, change `tests/unit/visits/counter-stays-on.test.ts` to match the new decision, record it in `docs/01-PROJECT.md`, and deploy. The beacon leaves every public page; the counts already stored stay until the firm decides otherwise.
