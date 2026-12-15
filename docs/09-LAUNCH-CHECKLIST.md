# 09 · Launch checklist

The old ProSites site stays online until the new site has been tested. Before changing DNS, save a copy of every current DNS record.

This list holds the conditions. The order, who does each step, how to check it and how to undo it, with proposed dates back from the launch on January 1, 2027 (D59): `docs/runbooks/launch.md`. The firm's own list of what it still has to send: `docs/firm/before-launch.md`.

## Before launch

- [ ] `CONTENT_MODE=production npm run content:check` passes: no TODO left that blocks launch, and all 21 review sections approved by the firm in writing (16 approved; 5 waiting on 2026-12-15, the Privacy Policy among them for its new paragraph). No photo is required since Q7
- [ ] The Google rating in `site.json` (`business.google_rating`) matches the firm's Google Business Profile on that day
- [ ] No yellow marker, review note or preview bar on any page in production mode
- [ ] Every page opens on desktop, tablet and phone; menu and dropdown work
- [ ] Phone and email links work; the bottom bar shows on phones; no WhatsApp anywhere
- [ ] Fax number shows in the footer and on Contact
- [ ] The seven form variables are set in Vercel's Production environment with the real values (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `LEADS_FROM_EMAIL`, `LEADS_NOTIFY_EMAIL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`). The production build refuses to run while one is missing or a Cloudflare Turnstile testing key is set (launch guard, `src/lib/forms/launch-guard.ts`); there is no switch to skip it
- [x] The lead-form Turnstile widget's hostname list in Cloudflare is exactly `shafiqhasancpa.com`, `www.shafiqhasancpa.com` and `dev.shafiqhasancpa.com`, the list the server accepts (`TURNSTILE_HOSTNAMES`, `06-SECURITY.md` → "Forms"). Done 2026-12-10, `www` added to both widgets
- [ ] `LEADS_NOTIFY_EMAIL` in Vercel Production set to `info@shcpausa.com` (the firm's answer Q48; during testing it is the developer's address), then redeploy
- [ ] `CHAIN_HEAD_EMAIL` set in Vercel Production (the owner's address for the Monday record email, `docs/runbooks/daily-job.md`). The production build refuses to run without it (launch guard)
- [ ] The test rows of 2026-12-09 and 2026-12-10 (the Phase 4, 5 and 6 live tests) and of the final live test deleted, by an owner in the admin (**Delete**, admin guide section 14), never by SQL: the admin's delete removes the notes and writes the Audit log row that keeps both chains whole
- [ ] All three forms send the email (check the spam folder too), store the lead, and show Thank You
- [ ] Client Login opens the existing portal in a new tab (no booking calendar: the firm has no booking link, Q26)
- [ ] Every row of `06-SECURITY.md` checked
- [x] Reading `leads` with the publishable key fails (the exact `curl` is in the Phase 6 pull request, "Owner steps"; it only reads). Done 2026-12-10: `leads`, `audit_log` and `staff` each return 401
- [ ] The public CSP and headers on the production domain: `curl -sI https://shafiqhasancpa.com/` shows the `content-security-policy` of `06-SECURITY.md`, no `x-powered-by`, no `set-cookie`, and `x-vercel-cache: HIT` on a second request
- [x] The Vercel Toolbar is off for Preview and Production (Project → Settings → General → Vercel Toolbar): the public CSP blocks its scripts. Done 2026-12-10
- [ ] The accepted `npm audit` findings looked at again (`06-SECURITY.md` → "Dependencies", re-check date 2027-03-10)
- [ ] Supabase moved to Pro; each team member shows on the admin's **Team** page as "Active" with Authenticator "Set up" (or the owner chose the "Optional for staff" rule in Settings)
- [ ] Supabase Pro: Authentication → Attack Protection → **leaked-password protection on** (owner decision D6; `06-SECURITY.md` → "Admin", remaining risk). The firm knows to watch the Auth logs for many failed code checks on one account
- [ ] Admin: the only account today is the developer's test account. Before handover, an owner invites the firm's people on the **Team** page ("Invite a person"; `docs/firm/admin-guide.md` section 11), then removes the developer's account there ("Remove": access ends and the sign-in is blocked; `docs/runbooks/removing-a-person.md`)
- [ ] Admin: the two admin variables are set in Vercel Production (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY`, the admin widget's real sitekey) and `NEXT_PUBLIC_SUPABASE_URL` is `https://<project ref>.supabase.co`; the production build refuses otherwise (launch guard)
- [ ] Admin: every Supabase setting of `08-SETUP.md` → "Admin: Supabase settings and owner steps" checked again; Authentication → Sessions time-box 8 hours and inactivity 1 hour (Pro)
- [ ] Admin: Site URL in Supabase changed to `https://www.shafiqhasancpa.com` (the site's address in `content/site.json` → `site.domain`; corrected 2026-12-15, it said the bare domain) and `https://www.shafiqhasancpa.com/admin/**` added to the Redirect URLs; the admin Turnstile widget's hostname list holds the production domain (it holds `shafiqhasancpa.com` and `www.shafiqhasancpa.com` since 2026-12-10)
- [ ] Vercel Firewall (`06-SECURITY.md` → "Rate limit"): until Pro, the one Hobby rule "POST limit per IP" (every POST, 20 per 60 s per IP) is published and answers 429, not just logs. **Open:** published in log mode on 2026-12-10; switch it to 429 after one or two days of logs
- [ ] Vercel Pro: the Hobby rule replaced by two rules: "Admin sign-in POSTs" (POST to a path starting `/admin/session/`, or `/admin/logout`, `/admin/leads/export`; 10 per 60 s per IP; deny, kept for 15 minutes) above "Other POSTs" (every other POST; 20 per 60 s per IP; 429). Each first in log mode for a day. Also "Admin work POSTs" and "Visit counter" if the plan allows that many rules (owner decision N-D11, `docs/admin-v2-plan.md`; the visit counter's limit is 30 a minute in N-D11 and 60 in G5: the owner picks one)
- [ ] Admin: the firm has reviewed the admin's text (`content/admin.json`) and the invite and reset email templates. The staff guide for the firm: `docs/firm/admin-guide.md`
- [ ] Admin: the live test of the pull request (invite, set password, authenticator, a lead, status, note, export, audit rows, sign-out, three refused attempts) passes on the production domain
- [ ] Every public page meets the performance budget (`00-PERFORMANCE.md` §4) in Lighthouse mobile mode; axe run on every page
- [x] `npm run build` lists every public route as static. Proof: `src/app/(site)/layout.tsx` exports `ensureStatic = "navigation"`, so the build fails if any public page is not static; CI's `check` job builds on every pull request (green on PR #29, run 49171669111). Check the production build's route list once more on launch day
- [x] `/dev/components` blocked: both developer pages (`/dev/components`, `/dev/components/transition`) answer 404 on the live site. Proof: `src/app/(site)/dev/dev-only.ts` calls `notFound()` when `CONTENT_MODE=production`, and the `/dev` layout and both pages call it first; they are also never indexed (`tests/e2e/seo.spec.ts`)
- [ ] **Secret scanning once the repo is private (decide here):** secret scanning and push protection are free only on a public repository (on since 2026-12-10, with Dependabot security updates; `core.hooksPath` set the same day). For a private organization repository they need GitHub Team ($4 per user a month) plus the paid Secret Protection add-on (price to confirm on github.com/pricing). Without it, the two commit hooks and the gitleaks job in CI remain (`06-SECURITY.md` → "Secrets")
- [ ] **GitHub repo made private** (it is public during development so the free Vercel plan can deploy it): `gh repo edit IlmulQuran-USA/shafiq-hasan-cpa-pllc --visibility private --accept-visibility-change-consequences`, then confirm deploys still work (Vercel Pro)
- [ ] GitHub repo, Vercel project and Supabase project transferred to the firm's own accounts, together with the Resend and Cloudflare Turnstile accounts (not in the firm's name yet)

## Launch day

- [ ] DNS TTL lowered the day before (300 seconds)
- [ ] Domain added in Vercel; A and `www` records changed. **MX records untouched**
- [ ] Resend SPF and DKIM records added (done for `notify.shafiqhasancpa.com` on 2026-12-09, see `08-SETUP.md`); DMARC: first check whether `shafiqhasancpa.com` already has a `_dmarc` record. Resend's suggested `_dmarc` record was not added. Add one only if none exists, so the firm's existing mail policy is not replaced
- [ ] `CONTENT_MODE=production` set in Vercel's Production environment, then redeploy
- [ ] HTTPS on every page; `http` redirects to `https`
- [ ] HSTS `includeSubDomains` decided (owner decision D10): only after listing every subdomain of `shafiqhasancpa.com` (mail, portal, `notify`, others) and confirming each serves HTTPS; then add it in `src/lib/security/headers.ts` and its test. Preload is a separate, hard-to-undo step
- [ ] 5 to 10 old `.php` addresses land on the right new page
- [ ] A wrong URL shows the 404 page
- [ ] `robots.txt` allows indexing; `sitemap.xml` uses the real domain

## After launch

- [ ] Google Search Console (the firm's account) verified, sitemap submitted
- [ ] Google Business Profile shows the same name, address, phone and website (no booking link: the firm has none, D31). The site links to its reviews as "Google reviews" (D30)
- [ ] Performance budget checked again on the production domain (PageSpeed Insights, mobile)
- [ ] Schema checked with the Rich Results Test
- [ ] Search Console's 404 list and Core Web Vitals report watched for 2 to 4 weeks
- [ ] The firm holds ownership of every account and one backup
- [ ] ProSites cancelled only after the new site, the email and the client portal all work (the current portal and newsletter are ProSites / CPA Site Solutions services)
