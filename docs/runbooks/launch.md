# Runbook · From today to the day after launch

Written 2026-12-15; rewritten 2026-12-16 for the owner's decisions of that day (the new domain, the Hobby plan, the accounts in the firm's name, the firm's review complete). The firm wants the site live on **January 1, 2027** (D59). This is one ordered list built from `docs/09-LAUNCH-CHECKLIST.md`, `docs/08-SETUP.md`, `docs/10-OPEN-ITEMS.md` and the other runbooks. The checklist stays the list of conditions; this runbook is the order and the "how". Keep both in step.

**Dates.** Every date below is a **proposed latest date**, counted back from January 1, 2027. It is a proposal, not an agreement with the firm. A step may always be done earlier.

**Who.** "Developer" is the person who built the site. "Owner" is the person who holds the accounts. "Firm" is Shafiq Hasan CPA P.L.L.C. (an answer or an action of its staff). Claude never runs a command against the live database, the Supabase dashboard, Vercel, Cloudflare or DNS: those steps are the owner's.

**Waits for.** A step marked **Waits for** cannot start until that is settled (question numbers are those of `docs/firm/open-questions.md`, the D numbers those of the firm's second document, `docs/handoff/03-Information-Checklist.md`). A step marked **Waiting for the owner's decision** depends on a paid plan nobody has decided on yet; it stays in the list until the owner decides. The firm's one-page list: `docs/firm/before-launch.md`.

## The two domains (owner, 2026-12-16)

| | **shcpausa.com** (the new address) | **shafiqhasancpa.com** (the old address) |
|---|---|---|
| What it does | The site lives at **https://www.shcpausa.com** (`content/site.json` → `site.domain`: canonical links, the sitemap, `robots.txt`, the share data, the structured data, the hosts the visit counter counts on, the admin's email links). `shcpausa.com` redirects to `www` | Both forms send every address, path and query kept, to the same address on https://www.shcpausa.com with a permanent redirect. It never serves a page, a form or the admin |
| DNS | At GoDaddy. An unused Managed WordPress site runs on it today. The firm's email (info@shcpausa.com, where website requests go) uses it | At GoDaddy. The old ProSites site runs on it until launch day. `notify.shafiqhasancpa.com` (Resend, the site's sending domain) lives in it |
| When | **Before launch day** (B5): Production stays in preview mode until launch day, so every page says `noindex`, `robots.txt` disallows everything and the preview bar shows | **On launch day only** (E2, E3) |
| Registration | | Kept for good (the redirects, the sending domain) |

`dev.shafiqhasancpa.com` stays the test address until launch (F3 decides what it shows afterwards).

**How an old address reaches the new one.** The app does it (`next.config.ts`, rules on the Host header, tested in `tests/unit/site/old-domain.test.ts` and `tests/e2e/redirects.spec.ts`):
- `https://shafiqhasancpa.com/about.php` or `https://www.shafiqhasancpa.com/about.php` → **one** 301 to `https://www.shcpausa.com/about`. Every old `.php` address goes straight to its new page, in any letter case, the query kept.
- Any other address → one 301 to the same path and query on `https://www.shcpausa.com`.
- `http://…` first gets Vercel's own redirect to `https://` (Vercel does that before the app): two hops. An address with a trailing slash first loses the slash (308, on the old domain), then the 301: two hops.
- The rules match only those two host names, so they do nothing until the old domain is added to the Vercel project (E2), and never touch `dev.shafiqhasancpa.com`. Next.js never redirects `/_next/…` (the site's hashed build files): the only addresses the old domain still answers itself; no page, form or data is among them.
- **The owner step that keeps it one hop:** in Vercel, add both old forms as ordinary domains of the Production environment, **without** Vercel's "Redirect to another domain" setting (E2). With that setting Vercel would redirect first and the app second: `/about.php` would take two hops (to `https://www.shcpausa.com/about.php`, then to `/about`).

**Where the checklist and the code disagree, the code wins.** Found on 2026-12-15, updated 2026-12-16:

| Checklist said | The code says | Used here |
|---|---|---|
| "all 21 review sections approved … the required photo is in place" | All 21 sections carrying a review flag are approved since 2026-12-16 (the owner: the firm's review of the whole site is complete). No photo is required since Q7: the gate lists both photo slots as optional | No approval or photo step left |
| Supabase Site URL: the bare domain | The site's address is `https://www.shcpausa.com` (`site.domain`) | Site URL `https://www.shcpausa.com` (B6) |
| "The test rows … deleted from `leads`" | A lead is deleted through the admin's **Delete** (`public.admin_delete_leads`): it removes the notes with it and writes the Audit log row that keeps both chains whole. Notes are add-only (a trigger refuses other deletes) | Deleted in the admin by an owner, never by SQL |
| "Google Business Profile shows … booking link" | There is no booking link (`links.booking_url` = "NONE", D31) | Name, address, phone and website only |

---

## Phase A · Now to December 18: answers from the firm

### A1. The firm approves the five open sections: done 2026-12-16
- The owner stated on 2026-12-16 that the whole site has been reviewed and every text stays as it is. The five sections that waited (Home "How it works" and "Frequently asked questions", About "Who we are", Services "One firm for your accounting and tax needs", the Privacy Policy with its "Third-party services" paragraph) carry `"reviewed": true` since the pull request "domain-shcpausa". No wording changed.
- **Check:** `CONTENT_MODE=production npm run content:check` reports 0 sections awaiting review and "ready to launch" for content.

### A2. The answers that set up the accounts
- **Who:** the firm.
- **What:** who signs in to the admin and who is an owner (question 23, names and addresses sent to the developer directly); the address of the Monday record email (24); which company hosts the firm's email (D56 still open); which subdomains of shcpausa.com and of shafiqhasancpa.com are in use (31); the items only Shafiq Hasan can answer (D3, D8, D11–D15, D26, D33, D43, D44, D49, D52, D53, D55, D58).
- **Proposed latest date:** December 18.

### A3. The paid plans
- **Vercel:** decided 2026-12-16: the site stays on the **Hobby** plan at launch (the owner's decision). No upgrade step. Vercel's Fair Use Guidelines require Pro for commercial use; the owner knows it, and the fallback is one month of Pro (`10-OPEN-ITEMS.md`).
- **Supabase Pro: waiting for the owner's decision.** It gives daily backups (`06-SECURITY.md` → "Backups"), the session time-box of 8 hours and the 1-hour inactivity timeout (D5), and leaked-password protection (D6). A free project is also paused after a period without use. The project is in "shcpausa's Org" on the Free plan (2026-12-16).
- **GitHub secret scanning once the repository is private: waiting for the owner's decision.** Secret scanning and push protection are free only while the repository is public. The repository is now in a personal account (shcpausa), not an organization; what GitHub sells for a private repository there is on github.com/pricing (not written here). Without it, the two commit hooks and the gitleaks job in CI still run (`06-SECURITY.md` → "Secrets").
- **Prices:** on each provider's pricing page on the day; none is written here.

---

## Phase B · December 16 to 23: accounts, settings and the new domain

### B1. The accounts in the firm's name: done 2026-12-16
Recorded as the owner reported it. All were opened with the firm's own Gmail address (not info@shcpausa.com as D57 said; the address is not written in this repository).
- **GitHub:** the repository was transferred to the personal account **shcpausa**: `https://github.com/shcpausa/shafiq-hasan-cpa-pllc`. Not an organization: Vercel's Hobby plan does not deploy a private repository owned by an organization. The organization **Shafiq-Hasan-PLLC** exists and stays empty. **Never create a repository named `shafiq-hasan-cpa-pllc` there or under the first owner's account:** GitHub's redirects from the old address would break. The developer stays a collaborator.
- **Vercel:** the project was moved to the team **shcpausa-2077** (Hobby) with a project transfer request. The domain, the environment variables, the firewall rule and the Git link came with it.
- **Supabase:** the project was moved to **"shcpausa's Org"** (Free) with a project transfer. The project ref, its address and the keys did not change. The developer's account stays in that organization as Developer.
- **Resend:** the firm's account is an Admin of the team, renamed **"Shafiq Hasan CPA"**. The sending domain `notify.shafiqhasancpa.com` and both API keys are unchanged. The developer leaves the team after launch (F1).
- **Cloudflare Turnstile:** two new widgets in the firm's account, **"Lead forms"** and **"Staff sign-in"**, both Managed, hostnames `shcpausa.com`, `www.shcpausa.com` and `dev.shafiqhasancpa.com`, with the new keys in Vercel (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY`) and in Supabase (the captcha secret).
- **Still to confirm (the live test of the new widgets):** after the pull request "domain-shcpausa" is merged and deployed, one Contact form on dev.shafiqhasancpa.com arrives by email and appears in the admin, and one staff sign-in on dev.shafiqhasancpa.com passes. **Proposed latest date:** December 18.
- Two-factor sign-in on every account (`06-SECURITY.md` → "Accounts").

### B2. The daily job is listed again (after the next merge)
- **Why:** Vercel now lists cron jobs under **Schedules** and calls Cron Jobs a legacy feature. After the transfer the list was empty; the job in `vercel.json` is registered again by the next production deployment.
- **Who:** the owner, after the next merge into `main` has deployed to Production.
- **Where:** Vercel → the project → **Settings → Cron Jobs** (or **Schedules**, where Vercel now lists them).
- **Check:** `/cron/daily` is listed, schedule `0 13 * * *`. The next morning Vercel → **Logs** shows a `/cron/daily` request with no `[jobs] … refused` line (once B8 is done).
- **If it is not listed:** tell the developer; do not add it by hand until it is known why. Moving to Schedules is an open item, not part of this step (`10-OPEN-ITEMS.md`).
- **Proposed latest date:** the day the pull request "domain-shcpausa" is merged.

### B3. Supabase Pro and its settings: waiting for the owner's decision
- **Who:** the owner, with the firm's payment method, in "shcpausa's Org", once A3 says yes.
- **Where:** Supabase → the organization → **Billing** → Pro. Then:
  - **Authentication → Sessions:** "Time-box user sessions" **8 hours**, "Inactivity timeout" **1 hour** (`08-SETUP.md`, owner decision D5).
  - **Authentication → Attack Protection:** leaked-password protection **on** (owner decision D6).
  - **Database → Backups:** daily backups listed.
- **Check:** the billing page shows Pro; each setting shows its value after reloading the page. A restore test is described in `docs/runbooks/restoring.md`.
- **Undo:** set the old value on the same screen; downgrade on the billing page (the Pro settings stop working).
- **Proposed latest dates:** the plan December 21, the settings December 22.

### B4. The firewall: from logging to answering 429
- **Who:** the owner.
- **The site keeps one rule on the Hobby plan:** "POST limit per IP" (every POST, 20 per 60 seconds per IP), in log mode since 2026-12-10. First read its log: Vercel → the project → **Firewall** → **Overview**, the rule's matches over the last days (`vercel firewall rules inspect "POST limit per IP"` shows the rule from a terminal). If no ordinary visitor or staff member went over the limit: **Firewall → Rules** → "POST limit per IP" → when the limit is exceeded: **429** (Rate Limit) instead of Log → **Save** → **Publish** (the dashboard asks to confirm).
- No other rule is added at launch (the rules for Pro in `06-SECURITY.md` apply only if the project moves to Pro).
- **Check:** **Firewall → Overview** shows the rule published and active; the log shows no ordinary visitor refused; one form on dev.shafiqhasancpa.com still sends.
- **Undo:** set the action back to Log and publish (takes effect at once).
- **Proposed latest date:** December 16.

### B5. Point shcpausa.com at the site (before launch day)
- **Who:** the owner, with the GoDaddy login for shcpausa.com.
- **Waits for:** the pull request "domain-shcpausa" merged and deployed (the server accepts Turnstile tokens from `shcpausa.com` and `www.shcpausa.com` only from that deployment on).
- **First, save the DNS records:** GoDaddy → shcpausa.com → **DNS** → **Export zone file** (or a screenshot of every record, with type, name, value and TTL). Keep the copy outside GoDaddy. Note in it the **MX** records and every record of the firm's email (`TXT` for SPF, DKIM, any `_dmarc`, email `CNAME`s).
- **Then in Vercel:** the project → **Settings → Domains** → **Add** `www.shcpausa.com` (connected to Production; the main address, as in `content/site.json`), and **Add** `shcpausa.com` set to **redirect to** `www.shcpausa.com` (308). Vercel then shows the DNS records it needs.
- **Then in GoDaddy:** change **only** the two records that point the website: the bare domain (`@`, an `A` record) and `www`, to the values Vercel shows. **Leave the MX records and every other email record untouched**: info@shcpausa.com is the firm's address and where website requests go. If GoDaddy will not change a record while the domain is attached to the Managed WordPress site, detach the domain there first; the WordPress plan itself stays until F3.
- **Check:**
  - Vercel → **Domains** shows both as "Valid Configuration" with a certificate.
  - `https://www.shcpausa.com/` shows the site with the preview bar; `https://www.shcpausa.com/robots.txt` disallows everything; a page's source has `noindex, nofollow`.
  - `curl -sI https://shcpausa.com/` answers 308 to `https://www.shcpausa.com/`.
  - An email from an outside address to info@shcpausa.com still arrives, and a reply from it still arrives outside (mail untouched).
- **Why before launch day is safe:** Production stays `CONTENT_MODE=preview` until E1, and in preview mode every page is `noindex`, `robots.txt` disallows everything and the preview bar shows. Search engines are not invited before launch day.
- **Undo:** put back the saved records (the WordPress site comes back once the old TTL runs out); remove the two domains in Vercel.
- **Proposed latest date:** December 22.

### B6. Supabase for the new domain (before launch day)
- **Who:** the owner, after B5.
- **Where:** Supabase → **Authentication → URL Configuration**:
  - **Site URL:** `https://www.shcpausa.com` (from `https://dev.shafiqhasancpa.com`). The Site URL is one value and can be right for only one address: the invitation and reset emails then open on `www.shcpausa.com` (`08-SETUP.md`, the templates use `{{ .SiteURL }}`).
  - **Redirect URLs:** add `https://www.shcpausa.com/admin/**`; keep `https://dev.shafiqhasancpa.com/admin/**` until F3; remove `https://shafiqhasancpa.com/admin/**` (the old domain never serves the admin).
- **Check:** an owner sends a test invitation to their own second address: the link opens `https://www.shcpausa.com/admin/auth/confirm…` and leads to "choose a password". Withdraw it afterwards (**Team**).
- **Undo:** the old values on the same screen.
- **Proposed latest date:** December 22.

### B7. The repository made private
- **Who:** the owner (the shcpausa GitHub account).
- **Before, for the developer:** on the Hobby plan Vercel deploys a commit of a private repository only when its author is the GitHub account that owns the Vercel team, here **shcpausa**. From this step on:
  - in the developer's clone of this project only (not `--global`): `git config user.name` and `git config user.email` are those of the shcpausa GitHub account (an address listed under that account's GitHub → **Settings → Emails**);
  - `gh` is signed in as shcpausa for this project (`gh auth login`, or `gh auth switch` when both accounts are signed in);
  - pull requests are opened and merged by the shcpausa account.
- **Where:** `gh repo edit shcpausa/shafiq-hasan-cpa-pllc --visibility private --accept-visibility-change-consequences`, or GitHub → the repository → **Settings → General → Danger Zone → Change visibility**.
- **Check:** a new commit on a branch, authored by shcpausa, gets its Vercel preview and green CI; secret scanning is on if it was bought (A3).
- **Undo:** make it public again on the same screen.
- **Proposed latest date:** December 22.
- **Waiting for the owner's decision:** the secret-scanning question of A3 (the step itself does not wait for it).

### B8. The daily job's token and its two variables
- **Who:** the owner. The full steps are in `docs/runbooks/daily-job.md` → "Setting it up (once)".
- **What:**
  1. Make the token on your own computer (the `node -e …` line in the runbook); it prints only the SHA-256.
  2. Vercel → Production: `CRON_SECRET` from the token file, marked Sensitive; `CHAIN_HEAD_EMAIL`, the address that gets the Monday record email.
  3. Supabase **SQL Editor**: the `insert into private.job_token …` of the runbook, with the SHA-256.
  4. Delete the token file and redeploy.
- **Check:** Vercel → **Settings → Cron Jobs** (or **Schedules**) → `/cron/daily` → **Run**: the log shows no `[jobs] … refused` line. On the next Monday the email arrives at `CHAIN_HEAD_EMAIL`, and **Audit log → Check the record** in the admin says the record is complete.
- **Undo:** remove the two variables and redeploy (the job then answers 404 and does nothing). A production build refuses to run without `CHAIN_HEAD_EMAIL` (launch guard).
- **Proposed latest date:** December 23.
- **Waits for:** question 24 (the address) and B2 (the job listed).

### B9. `LEADS_NOTIFY_EMAIL` to the firm
- **Who:** the owner.
- **Where:** Vercel → the project → **Settings → Environment Variables** → Production → `LEADS_NOTIFY_EMAIL` = `info@shcpausa.com` (Q48), then redeploy.
- **Check:** one Contact form on www.shcpausa.com reaches info@shcpausa.com (the firm also looks in the spam folder) and appears in the admin.
- **Undo:** set the developer's address again and redeploy.
- **Proposed latest date:** December 23.

---

## Phase C · December 28 to 29: people and test data

### C1. The first owner account for the firm
- **Who:** the developer (today the only account, an owner), with the firm's first owner.
- **Where:** the admin (`https://www.shcpausa.com/admin`) → **Team** → **Invite a person** → the person's address, role **Owner** (`docs/firm/admin-guide.md`, section 11). The person opens the email, chooses a password, sets up the authenticator app and signs in.
- **Then:** the firm's owner invites the rest of the team the same way.
- **Check:** on **Team**, each person shows as "Active" with Authenticator "Set up".
- **Undo:** **Team** → the person's row → **Remove** (`docs/runbooks/removing-a-person.md`).
- **Proposed latest date:** December 28.
- **Waits for:** question 23 (who signs in, who is an owner).

### C2. The live test on www.shcpausa.com
- **Who:** the developer, with the firm's first owner.
- **What:** all three forms send the email to info@shcpausa.com (look in the spam folder too), store the lead and show Thank You; "Admin Login" in the top bar opens the admin's sign-in; in the admin, the live test of `09-LAUNCH-CHECKLIST.md`: invite, set password, authenticator, a lead, status, note, export, the Audit log rows, sign-out, and the three refused attempts of that pull request's test.
- **Check:** every item passes; nothing is written in the logs but short codes.
- **Proposed latest date:** December 29.

### C3. Delete the test rows
- **Who:** an owner, in the admin (the code wins over the checklist: never by SQL).
- **Where:** **Leads** → filter or search the test rows of 2026-12-09, 2026-12-10, B1, B9 and C2 → tick them (up to 30 at a time) → **Delete** → reason "Test data before launch" → type DELETE → **Delete for good** (admin guide, section 14).
- **Check:** the Leads list shows none of them; the Audit log has one delete row per lead without any name or contact detail; **Check the record** still says the record is complete.
- **Undo:** none: deletion is final. Export them first (**Export**) if a copy is wanted, and delete the file afterwards.
- **Proposed latest date:** December 29.

---

## Phase D · December 30 to 31: before the switch

### D1. The old domain: save the DNS records, then lower the TTL
- **Who:** the person with the GoDaddy login for shafiqhasancpa.com.
- **Where:** GoDaddy → shafiqhasancpa.com → **DNS** → **Export zone file** (or a screenshot of every record, with type, name, value and TTL). Keep the copy outside GoDaddy.
- **Then:** the TTL of the apex `A` record and of the record for `www` → **300 seconds**. **Do not touch the MX records**, nor any email record, nor the records of `notify.shafiqhasancpa.com` (Resend: `resend._domainkey.notify`, `rsend.notify`, `send.notify`), nor `dev`.
- **Check:** the saved copy lists the MX, SPF (`TXT`), DKIM and any `_dmarc` records and the `notify` and `dev` records; `nslookup -type=A shafiqhasancpa.com` still answers the old (ProSites) address.
- **Undo:** set the old TTL again.
- **Proposed latest date:** December 30 (at least one day before the switch, so the old TTL runs out).
- **Waits for:** question 30 (registrar access).

### D2. The production build, rehearsed
- **Who:** the developer.
- **Where:** on the developer's computer, `CONTENT_MODE=production npm run content:check`.
- **Check:** "ready to launch" for content (0 items block launch since 2026-12-16). The gate also checks the launch guard's variables, which exist only in Vercel; locally it lists them as missing, and that part is checked in E1.
- **Proposed latest date:** December 31.

---

## Phase E · January 1, 2027: launch day

### E1. `CONTENT_MODE=production`, then redeploy
- **Who:** the owner.
- **Where:** Vercel → **Settings → Environment Variables** → Production → `CONTENT_MODE` = `production`; then **Deployments** → the latest Production deployment → **Redeploy**.
- **Why on the day and not before:** whether a page may be indexed depends only on this variable (`src/lib/site/indexing.ts`); set earlier, www.shcpausa.com and dev.shafiqhasancpa.com would invite search engines.
- **Check:** the build succeeds (it refuses to run while anything blocks launch or a launch-guard variable is missing); on www.shcpausa.com: no yellow marker, review note or preview bar; `/robots.txt` allows all but `/admin` and names `https://www.shcpausa.com/sitemap.xml`; `/dev/components` answers 404.
- **Undo:** set `CONTENT_MODE` back to `preview` and redeploy.

### E2. Add the old domain in Vercel
- **Who:** the owner.
- **Where:** Vercel → the project → **Settings → Domains** → **Add** `shafiqhasancpa.com` and **Add** `www.shafiqhasancpa.com`, **each connected to the Production environment, with no redirect set in Vercel**. If Vercel offers to redirect one form to the other, decline. The app sends both to the new domain in one hop (see "How an old address reaches the new one" above). Vercel then shows the DNS records it needs.
- **Check:** both appear in the list (as "Invalid Configuration" until E3).
- **Undo:** remove both on the same screen.

### E3. Point the old domain at Vercel
- **Who:** the person with the GoDaddy login for shafiqhasancpa.com.
- **Where:** GoDaddy → shafiqhasancpa.com → DNS: change the apex `A` record and the record for `www` to the values Vercel shows in E2. **MX records and every email record untouched; the `notify` (Resend) and `dev` records untouched.** DMARC: first check whether `_dmarc.shafiqhasancpa.com` already exists; add one only if none exists (`09-LAUNCH-CHECKLIST.md`).
- **Check:** Vercel → **Domains** shows both as "Valid Configuration" with a certificate; `curl -sI https://www.shafiqhasancpa.com/about.php` answers `301` with `location: https://www.shcpausa.com/about`; `curl -sI "https://shafiqhasancpa.com/services/tax?x=1"` answers `301` with `location: https://www.shcpausa.com/services/tax?x=1`; one Contact form on www.shcpausa.com still sends (the Resend domain untouched).
- **Undo:** put back the saved records of D1 (the old site comes back within the 300-second TTL).

### E4. The checks on the live domain
- **Who:** the developer.
- **What** (`09-LAUNCH-CHECKLIST.md`, "Before launch" and "Launch day"):
  - `curl -sI https://www.shcpausa.com/`: the public `content-security-policy` of `06-SECURITY.md`, no `x-powered-by`, no `set-cookie`; a second request shows `x-vercel-cache: HIT`.
  - `curl -sI http://shcpausa.com/` redirects to `https://`, then to `www`.
  - The old domain: 5 to 10 old `.php` addresses on both forms land on the right new page in one 301 (on `https://`); `https://www.shafiqhasancpa.com/admin` and `/free-consultation` redirect to the new domain; `http://` addresses first get Vercel's redirect to `https://`.
  - Every page opens on a phone and a computer; no WhatsApp; the fax shows in the footer and on Contact; Client Login opens the portal; "Google reviews" and Facebook open in a new tab; "Admin Login" (desktop top bar) opens the admin's sign-in in the same tab.
  - One form of each kind sends (the firm confirms the email); the lead appears in the admin.
  - A wrong address shows the 404 page.
  - `https://www.shcpausa.com/sitemap.xml` lists the pages on `https://www.shcpausa.com`.
  - Lighthouse mobile on every public page meets the budget (`00-PERFORMANCE.md` §4); the Rich Results Test reads the `AccountingService` block.
  - The admin: sign in, open a lead, sign out.
- **Undo:** if a check of the old domain fails badly, D1's saved records bring the old site back (E3's undo); if the new site fails badly, E1's undo puts it back into preview mode.

### E5. Google Search Console
- **Who:** the firm (its own Google account), with the developer.
- **New domain:** search.google.com/search-console → **Add property** → **Domain** `shcpausa.com` → it shows a `TXT` record → add it in GoDaddy DNS for shcpausa.com → **Verify**. Then **Sitemaps** → `https://www.shcpausa.com/sitemap.xml` → **Submit**. (The property may be verified before launch day; the sitemap is submitted after E1, when it lists the pages.)
- **Change of Address, after the redirect is live (E3):** the old domain's property (`shafiqhasancpa.com`; if it does not exist yet, add it as a **Domain** property with its own `TXT` record in GoDaddy DNS for shafiqhasancpa.com, and verify it) → **Settings → Change of address** → the new property `shcpausa.com` → follow Google's checks → **Confirm**.
- **Check:** both properties are verified; the sitemap shows "Success"; the old property shows the move as in progress.
- **Undo:** cancel the move in the old property's Change of address; remove the property and its `TXT` record.

### E6. The website link on the Google Business Profile and on Facebook
- **Who:** the firm.
- **Where:** the Google Business Profile → **Edit profile → Contact → Website** = `https://www.shcpausa.com`; the Facebook page → **Edit page info** (or **About → Contact info**) → website = `https://www.shcpausa.com`.
- **Check:** each shows the new address; clicking it opens the site. The Google Business Profile shows the same name, address and phone as the site (no booking link, D31).
- **Undo:** the old address on the same screen (it still redirects).

---

## Phase F · January 2, 2027: the day after launch

### F1. Remove the developer's accounts
- **Who:** the firm's owner (nobody can remove their own admin account, `docs/firm/admin-guide.md` section 11).
- **Admin:** **Team** → the developer's row → **Remove**, reason "Handover", a fresh 6-digit code if asked (`docs/runbooks/removing-a-person.md`). **Check:** the row shows "Removed"; the developer's sign-in is refused. **Undo:** **Restore** on the same row.
- **Resend:** the developer leaves the team "Shafiq Hasan CPA" (the firm's Admin account removes them under the team's members). **Check:** the member list shows only the firm.

### F2. Watch
- **Who:** the developer and the firm.
- **What:** Vercel → **Logs** for errors and `/cron/daily` (it runs every day; the first Monday record email on January 4, 2027); Search Console's 404 list, Core Web Vitals and the Change of Address for 2 to 4 weeks; the Google Business Profile and Facebook show the new website.

### F3. Later, not on the day
- The **WordPress plan** on shcpausa.com (GoDaddy Managed WordPress) may be cancelled once the MX records have been looked at (B5) and the new site answers on the domain.
- **dev.shafiqhasancpa.com:** decide what it shows after launch (look in Vercel → **Domains** which deployment it serves). Proposed: a redirect to `www.shcpausa.com` on the same screen (undo: remove the redirect). Keep it in the Turnstile widgets and the Supabase Redirect URLs until then.
- **HSTS `includeSubDomains`**, only after every subdomain is listed and serves HTTPS (`09-LAUNCH-CHECKLIST.md`, owner decision D10). It cannot be decided for one domain alone: the old domain's redirects are answered by the same app with the same headers, so the header would then cover the subdomains of shafiqhasancpa.com (`notify`, mail, any other) as well as those of shcpausa.com. **Waits for:** question 31.
- **Cancel ProSites** only after the new site, the email and the client portal all work. **Waits for:** question 29 (contract end).
- **The old domain's registration is kept for good** (the redirects and the Resend sending domain depend on it).
- **Moving the sending domain** from `notify.shafiqhasancpa.com` to the new domain is open (`10-OPEN-ITEMS.md`); nothing changes at launch.
- The old accounts (the developer's) closed once the firm holds every account and one backup.
- The retention rule (after v2, `docs/admin-v2-plan.md` P4): off until an owner turns it on. Once its migration (`20261215111104_after_v2_retention.sql`) is pushed and checked (the plan's owner steps), an owner chooses "12 months" in Settings → "Keep form requests" (the firm's 1 year, D54). Nothing is deleted on that day; the next morning's run deletes at most 200 of the leads older than 12 months. **Waits for:** its migration pushed (the pull request, #35, is merged).
