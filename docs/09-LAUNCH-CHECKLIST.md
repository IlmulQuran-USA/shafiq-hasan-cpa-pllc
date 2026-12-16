# 09 · Launch checklist

The site goes live at **https://www.shcpausa.com** (the owner's decision, 2026-12-16). The old domain, shafiqhasancpa.com, keeps the old ProSites site until launch day and from then on redirects every address to the new domain. Before changing the DNS of either domain, save a copy of every current DNS record.

This list holds the conditions. The order, who does each step, how to check it and how to undo it, with proposed dates back from the launch on January 1, 2027 (D59): `docs/runbooks/launch.md`. The firm's own list of what it still has to send: `docs/firm/before-launch.md`.

## Before launch

- [x] `CONTENT_MODE=production npm run content:check` passes for content: no TODO left that blocks launch, and all 21 review sections approved by the firm. The last five were approved on 2026-12-16 (the owner: the firm's review of the whole site is complete, every text stays as it is). No photo is required since Q7
- [ ] The Google rating in `site.json` (`business.google_rating`) matches the firm's Google Business Profile on that day
- [ ] No yellow marker, review note or preview bar on any page in production mode
- [ ] Every page opens on desktop, tablet and phone; menu and dropdown work
- [ ] Phone and email links work; the bottom bar shows on phones; no WhatsApp anywhere
- [ ] Fax number shows in the footer and on Contact
- [ ] The seven form variables are set in Vercel's Production environment with the real values (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `LEADS_FROM_EMAIL`, `LEADS_NOTIFY_EMAIL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`). The production build refuses to run while one is missing or a Cloudflare Turnstile testing key is set (launch guard, `src/lib/forms/launch-guard.ts`); there is no switch to skip it
- [ ] The Turnstile widgets in the firm's Cloudflare account ("Lead forms" and "Staff sign-in", both Managed, reported by the owner on 2026-12-16) list exactly `shcpausa.com`, `www.shcpausa.com` and `dev.shafiqhasancpa.com`, the list the server accepts (`TURNSTILE_HOSTNAMES`, `06-SECURITY.md` → "Forms"); their keys are in Vercel and Supabase. **Open:** the live test of the new widgets (one form and one staff sign-in on dev.shafiqhasancpa.com) is still to be confirmed. The old domain is not on the list: it serves no form
- [ ] `LEADS_NOTIFY_EMAIL` in Vercel Production set to `info@shcpausa.com` (the firm's answer Q48; during testing it is the developer's address), then redeploy
- [ ] `CHAIN_HEAD_EMAIL` set in Vercel Production (the owner's address for the Monday record email, `docs/runbooks/daily-job.md`). The production build refuses to run without it (launch guard)
- [ ] After the first production deployment since the project moved to the firm's Vercel team: `/cron/daily` is listed again under **Settings → Cron Jobs** (Vercel now lists them under **Schedules**). After the transfer the list was empty (2026-12-16)
- [ ] The test rows of 2026-12-09 and 2026-12-10 (the Phase 4, 5 and 6 live tests) and of the final live tests deleted, by an owner in the admin (**Delete**, admin guide section 14), never by SQL: the admin's delete removes the notes and writes the Audit log row that keeps both chains whole
- [ ] All three forms send the email (check the spam folder too), store the lead, and show Thank You
- [ ] Client Login opens the existing portal in a new tab (no booking calendar: the firm has no booking link, Q26); Admin Login (desktop top bar) opens the admin's sign-in in the same tab
- [ ] Every row of `06-SECURITY.md` checked
- [x] Reading `leads` with the publishable key fails (the exact `curl` is in the Phase 6 pull request, "Owner steps"; it only reads). Done 2026-12-10: `leads`, `audit_log` and `staff` each return 401
- [ ] The public CSP and headers on the production domain: `curl -sI https://www.shcpausa.com/` shows the `content-security-policy` of `06-SECURITY.md`, no `x-powered-by`, no `set-cookie`, and `x-vercel-cache: HIT` on a second request
- [x] The Vercel Toolbar is off for Preview and Production (Project → Settings → General → Vercel Toolbar): the public CSP blocks its scripts. Done 2026-12-10
- [ ] The accepted `npm audit` findings looked at again (`06-SECURITY.md` → "Dependencies", re-check date 2027-03-10)
- [ ] Each team member shows on the admin's **Team** page as "Active" with Authenticator "Set up" (or the owner chose the "Optional for staff" rule in Settings)
- [ ] **Supabase Pro (waiting for the owner's decision; the project is on the Free plan since the transfer, 2026-12-16):** the plan; Authentication → Attack Protection → **leaked-password protection on** (owner decision D6; `06-SECURITY.md` → "Admin", remaining risk); Authentication → Sessions time-box 8 hours and inactivity 1 hour (D5); daily backups. The firm knows to watch the Auth logs for many failed code checks on one account
- [ ] Admin: the only account today is the developer's test account. Before handover, an owner invites the firm's people on the **Team** page ("Invite a person"; `docs/firm/admin-guide.md` section 11), then removes the developer's account there ("Remove": access ends and the sign-in is blocked; `docs/runbooks/removing-a-person.md`)
- [ ] Admin: the two admin variables are set in Vercel Production (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY`, the "Staff sign-in" widget's sitekey) and `NEXT_PUBLIC_SUPABASE_URL` is `https://<project ref>.supabase.co`; the production build refuses otherwise (launch guard)
- [ ] Admin: every Supabase setting of `08-SETUP.md` → "Admin: Supabase settings and owner steps" checked again
- [ ] Admin: Site URL in Supabase changed to `https://www.shcpausa.com` (the site's address in `content/site.json` → `site.domain`) and `https://www.shcpausa.com/admin/**` added to the Redirect URLs; `https://shafiqhasancpa.com/admin/**` removed (the old domain never serves the admin); `https://dev.shafiqhasancpa.com/admin/**` kept until dev's future is decided
- [ ] Vercel Firewall (`06-SECURITY.md` → "Rate limit"): the one rule "POST limit per IP" (every POST, 20 per 60 s per IP) is published and answers 429, not just logs. **Open:** published in log mode on 2026-12-10; switch it to 429 after reading its log. The site stays on the Hobby plan at launch (owner, 2026-12-16), so no other rule is added
- [ ] Admin: the firm has reviewed the admin's text (`content/admin.json`) and the invite and reset email templates. The staff guide for the firm: `docs/firm/admin-guide.md`
- [ ] Admin: the live test of the pull request (invite, set password, authenticator, a lead, status, note, export, audit rows, sign-out, three refused attempts) passes on www.shcpausa.com
- [ ] Every public page meets the performance budget (`00-PERFORMANCE.md` §4) in Lighthouse mobile mode; axe run on every page
- [x] `npm run build` lists every public route as static. Proof: `src/app/(site)/layout.tsx` exports `ensureStatic = "navigation"`, so the build fails if any public page is not static; CI's `check` job builds on every pull request (green on PR #29, run 49171669111). Check the production build's route list once more on launch day
- [x] `/dev/components` blocked: both developer pages (`/dev/components`, `/dev/components/transition`) answer 404 on the live site. Proof: `src/app/(site)/dev/dev-only.ts` calls `notFound()` when `CONTENT_MODE=production`, and the `/dev` layout and both pages call it first; they are also never indexed (`tests/e2e/seo.spec.ts`)
- [ ] **Secret scanning once the repo is private (waiting for the owner's decision):** secret scanning and push protection are free only on a public repository (on since 2026-12-10, with Dependabot security updates; `core.hooksPath` set the same day). The repository is now in the personal account shcpausa; what GitHub offers there for a private repository is on github.com/pricing. Without it, the two commit hooks and the gitleaks job in CI remain (`06-SECURITY.md` → "Secrets")
- [ ] **GitHub repo made private** (it is public during development): `gh repo edit shcpausa/shafiq-hasan-cpa-pllc --visibility private --accept-visibility-change-consequences`. On the Hobby plan Vercel then deploys only commits authored by the team owner's GitHub account (shcpausa): from then on the developer commits as shcpausa in this project, and pull requests are opened and merged by that account (`docs/runbooks/launch.md`, B7). Then confirm a branch still gets its preview
- [x] GitHub repo, Vercel project and Supabase project transferred to the firm's own accounts, with Resend and Cloudflare Turnstile in the firm's name (done 2026-12-16, as the owner reported it; `docs/runbooks/launch.md`, B1). The developer leaves the Resend team after launch

## Before launch day: the new domain (shcpausa.com)

- [ ] Every DNS record of shcpausa.com at GoDaddy saved (zone file or screenshot) before any change
- [ ] Domain added in Vercel: `www.shcpausa.com` (main address) and `shcpausa.com` redirecting to it. Only the bare domain's `A` record and the `www` record changed. **MX and every other email record untouched**; an email to info@shcpausa.com still arrives afterwards
- [ ] www.shcpausa.com shows the site in preview mode: preview bar, `robots.txt` disallowing everything, `noindex` on every page

## Launch day

- [ ] `CONTENT_MODE=production` set in Vercel's Production environment, then redeploy
- [ ] The old domain's DNS TTL lowered the day before (300 seconds), after saving every record
- [ ] The old domain added in Vercel, both forms connected to Production **without** Vercel's redirect setting (the app redirects them in one hop); its `A` and `www` records changed. **MX records, email records, `notify` (Resend) and `dev` untouched**
- [ ] Resend SPF and DKIM records in place (done for `notify.shafiqhasancpa.com` on 2026-12-09, see `08-SETUP.md`); DMARC: first check whether `shafiqhasancpa.com` already has a `_dmarc` record. Resend's suggested `_dmarc` record was not added. Add one only if none exists, so the firm's existing mail policy is not replaced
- [ ] HTTPS on every page of both domains; `http` redirects to `https`
- [ ] HSTS `includeSubDomains` decided (owner decision D10): only after listing every subdomain of `shcpausa.com` and of `shafiqhasancpa.com` (mail, portal, `notify`, `dev`, others) and confirming each serves HTTPS, because the old domain's redirects carry the site's headers too; then add it in `src/lib/security/headers.ts` and its test. Preload is a separate, hard-to-undo step
- [ ] 5 to 10 old `.php` addresses, on both forms of the old domain, land on the right new page of https://www.shcpausa.com in one redirect
- [ ] A wrong URL shows the 404 page
- [ ] `robots.txt` allows indexing; `sitemap.xml` uses `https://www.shcpausa.com`

## After launch

- [ ] Google Search Console (the firm's account): the `shcpausa.com` property verified, its sitemap submitted; "Change of Address" from the `shafiqhasancpa.com` property to it, once the redirect is live
- [ ] Google Business Profile and the Facebook page: the website link changed to https://www.shcpausa.com. The profile shows the same name, address and phone as the site (no booking link: the firm has none, D31). The site links to its reviews as "Google reviews" (D30)
- [ ] Performance budget checked again on the production domain (PageSpeed Insights, mobile)
- [ ] Schema checked with the Rich Results Test
- [ ] Search Console's 404 list, Core Web Vitals and the Change of Address watched for 2 to 4 weeks
- [ ] The firm holds ownership of every account and one backup; the developer has left the Resend team
- [ ] The GoDaddy Managed WordPress plan on shcpausa.com cancelled only after the MX records were looked at and the new site answers on the domain
- [ ] ProSites cancelled only after the new site, the email and the client portal all work (the current portal and newsletter are ProSites / CPA Site Solutions services). The registration of shafiqhasancpa.com is kept for good
