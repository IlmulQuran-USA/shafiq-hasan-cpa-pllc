# Runbook · From today to the day after launch

Written 2026-12-15. The firm wants the site live on **January 1, 2027** (D59). This is one ordered list built from `docs/09-LAUNCH-CHECKLIST.md`, `docs/08-SETUP.md`, `docs/10-OPEN-ITEMS.md` and the other runbooks. The checklist stays the list of conditions; this runbook is the order and the "how". Keep both in step.

**Dates.** Every date below is a **proposed latest date**, counted back from January 1, 2027. It is a proposal, not an agreement with the firm. A step may always be done earlier.

**Who.** "Developer" is the person who built the site. "Owner" is the person who holds the accounts until they move to the firm. "Firm" is Shafiq Hasan CPA P.L.L.C. (an answer or an action of its staff). Claude never runs a command against the live database, the Supabase dashboard or Vercel: those steps are the owner's.

**Waits for.** A step marked **Waits for** cannot start until the firm has answered that question (the numbers are those of `docs/firm/open-questions.md`, the D numbers those of the firm's second document, `docs/handoff/03-Information-Checklist.md`). The firm's one-page list: `docs/firm/before-launch.md`.

**Where the checklist and the code disagree, the code wins.** Found on 2026-12-15:

| Checklist says | The code says | Used here |
|---|---|---|
| "all 21 review sections approved … the required photo is in place" | 21 sections carry a review flag; 16 are approved and 5 wait (`npm run content:check`). No photo is required since Q7: the gate lists both photo slots as optional | The 5 open sections must be approved; no photo step |
| Supabase Site URL `https://shafiqhasancpa.com` | The site's address is `https://www.shafiqhasancpa.com` (`content/site.json` → `site.domain`: canonical links, the sitemap, the structured data, the assignment email's link) | Site URL `https://www.shafiqhasancpa.com`; both forms in the Redirect URLs |
| "The test rows … deleted from `leads`" | A lead is deleted through the admin's **Delete** (`public.admin_delete_leads`): it removes the notes with it and writes the Audit log row that keeps both chains whole. Notes are add-only (a trigger refuses other deletes) | Deleted in the admin by an owner, never by SQL |
| "Google Business Profile shows … booking link" | There is no booking link (`links.booking_url` = "NONE", D31) | Name, address, phone and website only |

---

## Phase A · Now to December 18: answers from the firm

### A1. The firm approves the five open sections (blocks launch)
- **Who:** the firm (the CPA for the Privacy Policy, D38).
- **Where:** dev.shafiqhasancpa.com: Home ("How it works", "Frequently asked questions"), About ("Who we are"), Services ("One firm for your accounting and tax needs"), Privacy Policy (whole page, with its new "Third-party services" paragraph). The list: `docs/handoff/04-Content-Review-Checklist.md`.
- **Then the developer:** adds `"reviewed": true` to each section the firm approved **in writing**, and nothing else, in a pull request that records who approved it and when.
- **Check:** `CONTENT_MODE=production npm run content:check` ends with no "[blocks]" line in "Sections awaiting review".
- **Undo:** remove the line again (the section then blocks a production build).
- **Proposed latest date:** December 18 for the firm, December 21 for the pull request.
- **Waits for:** questions 1 to 5.

### A2. The answers that set up the accounts
- **Who:** the firm.
- **What:** who signs in to the admin and who is an owner (question 23, names and addresses sent to the developer directly); the address of the Monday record email (24); who can log in to the domain registrar (GoDaddy) and which company hosts the firm's email (30, D56 still open); which subdomains of shafiqhasancpa.com are in use (31); yes to the paid plans (A3); the items only Shafiq Hasan can answer (D3, D8, D11–D15, D26, D33, D43, D44, D49, D52, D53, D55, D58).
- **Proposed latest date:** December 18.

### A3. The paid plans (a cost decision for the firm)
- **What and why:**
  - **Vercel Pro.** A firm's site is commercial use, which the Hobby plan does not allow (`08-SETUP.md`, Step 11). Pro is also needed to deploy from a **private** repository in an organization, and for the two firewall rules of B4.
  - **Supabase Pro.** Daily backups (`06-SECURITY.md` → "Backups"); the session time-box of 8 hours and the 1-hour inactivity timeout; leaked-password protection (owner decision D6). A free project is also paused after a period without use.
  - **GitHub Team plus Secret Protection** (optional; decide here). Secret scanning and push protection are free only while the repository is public. Without it, the two commit hooks and the gitleaks job in CI still run (`06-SECURITY.md` → "Secrets"). `09-LAUNCH-CHECKLIST.md` gives GitHub Team at $4 per user a month; the add-on's price is on github.com/pricing.
- **Prices:** on each provider's pricing page on the day; none is written here.
- **Waits for:** the firm's yes (the bill goes to the firm, after B1).

---

## Phase B · December 21 to 23: accounts, plans and settings

### B1. Move the accounts to info@shcpausa.com (D57)
- **Who:** the owner, with someone at the firm who can read info@shcpausa.com (each service sends a code or a link there).
- **Order:** GitHub, then Vercel, then Supabase, then Resend and Cloudflare, so each account that the next one links to is already the firm's.
- **Where:**
  - **GitHub:** create an organization owned by info@shcpausa.com; then the repository → **Settings → General → Danger Zone → Transfer ownership** to it. Vercel's Git link must then be reconnected to the new owner (Vercel → Project → **Settings → Git**).
  - **Vercel:** create the firm's team with info@shcpausa.com; then the project → **Settings → General → Transfer Project** to that team. The environment variables, domains and the cron job move with the project; check them afterwards (B6).
  - **Supabase:** create the firm's organization with info@shcpausa.com; then the project → **Project Settings → General → Transfer project** to it. The project's address and keys do not change.
  - **Resend and Cloudflare (Turnstile):** add info@shcpausa.com as a member with the owner role, or create the firm's own account and set the service up again there. If set up again: verify `notify.shafiqhasancpa.com` again in the new Resend account (new DNS values), make new API keys and new Turnstile widgets (same names, modes and hostnames as in `08-SETUP.md`), and change `RESEND_API_KEY`, the Supabase SMTP password, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY` and the Supabase captcha secret, then redeploy.
  - Two-factor sign-in on every account (`06-SECURITY.md` → "Accounts").
- **Check:** each dashboard shows the firm's organization or team as the owner; a new pull request still gets a Vercel preview and green CI; one Contact form on dev.shafiqhasancpa.com still arrives by email and appears in the admin.
- **Undo:** each transfer can be made back the same way while the old account still exists. Keep the old accounts until after launch (Phase F).
- **Proposed latest date:** December 21.
- **Waits for:** A3 (plans) and the firm's access to info@shcpausa.com.

### B2. Turn on the paid plans
- **Who:** the owner, with the firm's payment method, in the firm's accounts after B1.
- **Where:** Vercel → the firm's team → **Settings → Billing** → Pro. Supabase → the firm's organization → **Billing** → Pro. GitHub (if chosen) → the organization → **Settings → Billing and plans**.
- **Check:** each billing page shows the plan.
- **Undo:** downgrade on the same page (Pro-only settings stop working).
- **Proposed latest date:** December 21.
- **Waits for:** A3.

### B3. The settings that need the paid plans
- **Who:** the owner.
- **Supabase Pro:**
  - **Authentication → Sessions:** "Time-box user sessions" **8 hours**, "Inactivity timeout" **1 hour** (`08-SETUP.md`, owner decision D5).
  - **Authentication → Attack Protection:** leaked-password protection **on** (owner decision D6).
  - **Database → Backups:** daily backups listed.
- **Check:** each setting shows its value after reloading the page. A restore test is described in `docs/runbooks/restoring.md`.
- **Undo:** set the old value on the same screen.
- **Proposed latest date:** December 22.

### B4. The firewall: from logging to answering 429
- **Who:** the owner.
- **Now, on Hobby (can be done today):** the rule "POST limit per IP" (every POST, 20 per 60 seconds per IP) has been in log mode since 2026-12-10. First read its log: Vercel → the project → **Firewall** → **Overview**, the rule's matches over the last days (`vercel firewall rules inspect "POST limit per IP"` shows the rule from a terminal). If no ordinary visitor or staff member went over the limit: **Firewall → Rules** → "POST limit per IP" → when the limit is exceeded: **429** (Rate Limit) instead of Log → **Save** → **Publish** (the dashboard asks to confirm).
- **On Pro (after B2):** two rules replace it (`06-SECURITY.md` → "Rate limit"): "Admin sign-in POSTs" (POST to a path starting `/admin/session/`, or `/admin/logout` or `/admin/leads/export`; 10 per 60 seconds per IP; deny, kept for 15 minutes) placed above "Other POSTs" (every other POST; 20 per 60 seconds per IP; 429). Each first in log mode for one day, then active.
- **Also on Pro, if the plan allows that many rules (owner decision N-D11, `docs/admin-v2-plan.md`):** "Admin work POSTs" (`/admin/*`, 120 per minute per IP), so a busy office behind one address is not stopped by the 20-a-minute rule, and "Visit counter" (`GET /v`). The plan gives two limits for the visit counter, 30 a minute (N-D11) and 60 a minute with a 1-minute deny (G5): **the owner picks one** when setting it; until the visit counter is turned on, `/v` writes nothing and the rule can wait. If the plan does not allow that many rules, `/v` goes into "Other POSTs" as N-D11 says.
- **Check:** **Firewall → Overview** shows the rules published and active; the log shows no ordinary visitor refused; one form on dev.shafiqhasancpa.com still sends.
- **Undo:** set the action back to Log and publish (takes effect at once).
- **Proposed latest dates:** the Hobby rule active December 16; the two Pro rules in log mode December 22, active December 23.

### B5. The repository made private
- **Who:** the owner, after B2 (Vercel Pro).
- **Where:** `gh repo edit <firm organization>/shafiq-hasan-cpa-pllc --visibility private --accept-visibility-change-consequences`, or GitHub → the repository → **Settings → General → Danger Zone → Change visibility**.
- **Check:** a new commit on a branch still gets its Vercel preview and green CI; secret scanning is on if GitHub Team plus Secret Protection was chosen.
- **Undo:** make it public again on the same screen.
- **Proposed latest date:** December 22.
- **Waits for:** A3 (the secret-scanning decision).

### B6. The daily job's token and its two variables
- **Who:** the owner. The full steps are in `docs/runbooks/daily-job.md` → "Setting it up (once)".
- **What:**
  1. Make the token on your own computer (the `node -e …` line in the runbook); it prints only the SHA-256.
  2. Vercel → Production: `CRON_SECRET` from the token file, marked Sensitive; `CHAIN_HEAD_EMAIL`, the address that gets the Monday record email.
  3. Supabase **SQL Editor**: the `insert into private.job_token …` of the runbook, with the SHA-256.
  4. Delete the token file and redeploy.
- **Check:** Vercel → **Settings → Cron Jobs** → `/cron/daily` → **Run**: the log shows no `[jobs] … refused` line. On the next Monday the email arrives at `CHAIN_HEAD_EMAIL`, and **Audit log → Check the record** in the admin says the record is complete.
- **Undo:** remove the two variables and redeploy (the job then answers 404 and does nothing). A production build refuses to run without `CHAIN_HEAD_EMAIL` (launch guard).
- **Proposed latest date:** December 23.
- **Waits for:** question 24 (the address).

### B7. `LEADS_NOTIFY_EMAIL` to the firm
- **Who:** the owner.
- **Where:** Vercel → the project → **Settings → Environment Variables** → Production → `LEADS_NOTIFY_EMAIL` = `info@shcpausa.com` (Q48), then redeploy.
- **Check:** one Contact form on dev.shafiqhasancpa.com reaches info@shcpausa.com (the firm also looks in the spam folder) and appears in the admin.
- **Undo:** set the developer's address again and redeploy.
- **Proposed latest date:** December 23.

---

## Phase C · December 28 to 29: people and test data

### C1. The first owner account for the firm
- **Who:** the developer (today the only account, an owner), with the firm's first owner.
- **Where:** the admin → **Team** → **Invite a person** → the person's address, role **Owner** (`docs/firm/admin-guide.md`, section 11). The person opens the email, chooses a password, sets up the authenticator app and signs in.
- **Then:** the firm's owner invites the rest of the team the same way.
- **Check:** on **Team**, each person shows as "Active" with Authenticator "Set up".
- **Undo:** **Team** → the person's row → **Remove** (`docs/runbooks/removing-a-person.md`).
- **Proposed latest date:** December 28.
- **Waits for:** question 23 (who signs in, who is an owner).

### C2. The live test on dev.shafiqhasancpa.com
- **Who:** the developer, with the firm's first owner.
- **What:** all three forms send the email to info@shcpausa.com (look in the spam folder too), store the lead and show Thank You; in the admin, the live test of `09-LAUNCH-CHECKLIST.md`: invite, set password, authenticator, a lead, status, note, export, the Audit log rows, sign-out, and the three refused attempts of that pull request's test.
- **Check:** every item passes; nothing is written in the logs but short codes.
- **Proposed latest date:** December 29.

### C3. Delete the test rows
- **Who:** an owner, in the admin (the code wins over the checklist: never by SQL).
- **Where:** **Leads** → filter or search the test rows of 2026-12-09, 2026-12-10 and C2 → tick them (up to 30 at a time) → **Delete** → reason "Test data before launch" → type DELETE → **Delete for good** (admin guide, section 14).
- **Check:** the Leads list shows none of them; the Audit log has one delete row per lead without any name or contact detail; **Check the record** still says the record is complete.
- **Undo:** none: deletion is final. Export them first (**Export**) if a copy is wanted, and delete the file afterwards.
- **Proposed latest date:** December 29.

---

## Phase D · December 30 to 31: before the switch

### D1. Save the DNS records, then lower the TTL
- **Who:** the person with the registrar login (GoDaddy).
- **Where:** GoDaddy → the domain shafiqhasancpa.com → **DNS** → **Export zone file** (or a screenshot of every record, with type, name, value and TTL). Keep the copy outside GoDaddy.
- **Then:** the TTL of the apex `A` record and of the record for `www` → **300 seconds** (`09-LAUNCH-CHECKLIST.md`). **Do not touch the MX records**, nor the records of the firm's email and of `notify.shafiqhasancpa.com` (Resend).
- **Check:** the saved copy lists the MX, SPF (`TXT`), DKIM and any `_dmarc` records; `nslookup -type=A shafiqhasancpa.com` still answers the old (ProSites) address.
- **Undo:** set the old TTL again.
- **Proposed latest date:** December 30 (at least one day before the switch, so the old TTL runs out).
- **Waits for:** question 30 (registrar access).

### D2. The production build, rehearsed
- **Who:** the developer.
- **Where:** on the developer's computer, `CONTENT_MODE=production npm run content:check`.
- **Check:** "0 item(s) block launch". The gate also checks the launch guard's variables, which exist only in Vercel; locally it lists them as missing, and that part is checked in E2.
- **Proposed latest date:** December 31.
- **Waits for:** A1.

---

## Phase E · January 1, 2027: launch day

### E1. Add the domain in Vercel
- **Who:** the owner.
- **Where:** Vercel → the project → **Settings → Domains** → **Add** `www.shafiqhasancpa.com` (the main address, as in `content/site.json`) and `shafiqhasancpa.com`, the second one set to **redirect to** `www.shafiqhasancpa.com` (308). Vercel then shows the DNS records it needs.
- **Check:** both appear in the list (as "Invalid Configuration" until E3).
- **Undo:** remove the domain on the same screen.

### E2. `CONTENT_MODE=production`, then redeploy
- **Who:** the owner.
- **Where:** Vercel → **Settings → Environment Variables** → Production → `CONTENT_MODE` = `production`; then **Deployments** → the latest Production deployment → **Redeploy**.
- **Why on the day and not before:** whether a page may be indexed depends only on this variable (`src/lib/site/indexing.ts`); set earlier, dev.shafiqhasancpa.com would invite search engines.
- **Check:** the build succeeds (it refuses to run while anything blocks launch or a launch-guard variable is missing); on the deployment's own address: no yellow marker, review note or preview bar; `/robots.txt` allows all but `/admin` and names the sitemap; `/dev/components` answers 404.
- **Undo:** set `CONTENT_MODE` back to `preview` and redeploy.

### E3. Point the domain at Vercel
- **Who:** the person with the registrar login.
- **Where:** GoDaddy → DNS: change the apex `A` record and the record for `www` to the values Vercel shows in E1. **MX records untouched.** DMARC: first check whether `_dmarc.shafiqhasancpa.com` already exists; add one only if none exists (`09-LAUNCH-CHECKLIST.md`).
- **Check:** Vercel → **Domains** shows both as "Valid Configuration" with a certificate; `nslookup www.shafiqhasancpa.com` answers Vercel; a test email to info@shcpausa.com still arrives (mail untouched).
- **Undo:** put back the saved records of D1 (the old site comes back within the 300-second TTL).

### E4. Supabase for the live domain
- **Who:** the owner.
- **Where:** Supabase → **Authentication → URL Configuration**: Site URL `https://www.shafiqhasancpa.com` (code wins, see the table above); Redirect URLs keep `https://shafiqhasancpa.com/admin/**` and `https://dev.shafiqhasancpa.com/admin/**` and add `https://www.shafiqhasancpa.com/admin/**`.
- **Check:** an owner sends a test invitation to their own second address: the link opens `https://www.shafiqhasancpa.com/admin/auth/confirm…`. Withdraw it afterwards (**Team**).
- **Undo:** the old Site URL on the same screen.

### E5. The checks on the live domain
- **Who:** the developer.
- **What** (`09-LAUNCH-CHECKLIST.md`, "Before launch" and "Launch day"):
  - `curl -sI https://www.shafiqhasancpa.com/`: the public `content-security-policy` of `06-SECURITY.md`, no `x-powered-by`, no `set-cookie`; a second request shows `x-vercel-cache: HIT`.
  - `curl -sI http://shafiqhasancpa.com/` redirects to `https://`, then to `www`.
  - Every page opens on a phone and a computer; no WhatsApp; the fax shows in the footer and on Contact; Client Login opens the portal; "Google reviews" and Facebook open in a new tab.
  - One form of each kind sends (the firm confirms the email); the lead appears in the admin.
  - 5 to 10 old `.php` addresses land on the right new page; a wrong address shows the 404 page.
  - `https://www.shafiqhasancpa.com/sitemap.xml` lists the pages with the real domain.
  - Lighthouse mobile on every public page meets the budget (`00-PERFORMANCE.md` §4); the Rich Results Test reads the `AccountingService` block.
  - The admin: sign in, open a lead, sign out.
- **Undo:** if a check fails badly, D1's saved records bring the old site back (E3's undo).

### E6. Google Search Console
- **Who:** the firm (its own Google account), with the developer.
- **Where:** search.google.com/search-console → **Add property** → **Domain** `shafiqhasancpa.com` → it shows a `TXT` record → add it in GoDaddy DNS → **Verify**. Then **Sitemaps** → `https://www.shafiqhasancpa.com/sitemap.xml` → **Submit**.
- **Check:** the property is verified; the sitemap shows "Success".
- **Undo:** remove the property and the `TXT` record.

---

## Phase F · January 2, 2027: the day after launch

### F1. Remove the developer's account
- **Who:** the firm's owner (nobody can remove their own account, `docs/firm/admin-guide.md` section 11).
- **Where:** the admin → **Team** → the developer's row → **Remove**, reason "Handover", a fresh 6-digit code if asked (`docs/runbooks/removing-a-person.md`).
- **Check:** the row shows "Removed"; the developer's sign-in is refused.
- **Undo:** **Restore** on the same row.

### F2. Watch
- **Who:** the developer and the firm.
- **What:** Vercel → **Logs** for errors and `/cron/daily` (it runs every day; the first Monday record email on January 4, 2027); Search Console's 404 list and Core Web Vitals for 2 to 4 weeks; the Google Business Profile shows the same name, address, phone and website (no booking link, D31).

### F3. Later, not on the day
- HSTS `includeSubDomains`, only after every subdomain is listed and serves HTTPS (`09-LAUNCH-CHECKLIST.md`, owner decision D10). **Waits for:** question 31.
- dev.shafiqhasancpa.com: decide what it shows after launch (look in Vercel → **Domains** which deployment it serves). Proposed: a redirect to `www.shafiqhasancpa.com` on the same screen (undo: remove the redirect). Keep it in the Turnstile and Supabase lists until then.
- Cancel ProSites only after the new site, the email and the client portal all work. **Waits for:** question 29 (contract end).
- The old accounts (developer's) closed once the firm holds every account and one backup.
- The retention rule (after v2, `docs/admin-v2-plan.md` P4): off until an owner turns it on. Once its migration (`20261215111104_after_v2_retention.sql`) is pushed and checked (the plan's owner steps), an owner chooses "12 months" in Settings → "Keep form requests" (the firm's 1 year, D54). Nothing is deleted on that day; the next morning's run deletes at most 200 of the leads older than 12 months. **Waits for:** the retention pull request merged and its migration pushed.
