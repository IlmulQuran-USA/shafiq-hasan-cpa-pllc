# 09 · Launch checklist

The old ProSites site stays online until the new site has been tested. Before changing DNS, save a copy of every current DNS record.

## Before launch

- [ ] `CONTENT_MODE=production npm run content:check` passes: no TODO left, all 21 review sections approved by the firm in writing, the required photo is in place
- [ ] The Google rating in `site.json` matches the firm's Google Business Profile on that day
- [ ] No yellow marker, review note or preview bar on any page in production mode
- [ ] Every page opens on desktop, tablet and phone; menu and dropdown work
- [ ] Phone and email links work; the bottom bar shows on phones; no WhatsApp anywhere
- [ ] Fax number shows in the footer and on Contact
- [ ] The seven form variables are set in Vercel's Production environment with the real values (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `LEADS_FROM_EMAIL`, `LEADS_NOTIFY_EMAIL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`). The production build refuses to run while one is missing or a Cloudflare Turnstile testing key is set (launch guard, `src/lib/forms/launch-guard.ts`); there is no switch to skip it
- [ ] The Turnstile widget's hostname list in Cloudflare holds the production domain (and `www`)
- [ ] `LEADS_NOTIFY_EMAIL` in Vercel Production set to `info@shafiqhasancpa.com` (during testing it is the developer's address), then redeploy
- [ ] The test rows of 2026-12-09 deleted from `leads` (the Phase 4 live test)
- [ ] All three forms send the email (check the spam folder too), store the lead, and show Thank You
- [ ] Booking calendar opens; Client Login opens the existing portal in a new tab
- [ ] Every row of `06-SECURITY.md` checked
- [ ] Supabase moved to Pro; each staff member has MFA set up and a row in `staff`
- [ ] Admin: the only staff account today is the developer's test account. Before handover, invite the firm's staff (`08-SETUP.md` → "Admin: Supabase settings and owner steps"), then remove the developer's `staff` row and ban that user (`docs/runbooks/lost-phone.md` → "Someone leaves the firm")
- [ ] Admin: the two admin variables are set in Vercel Production (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY`, the admin widget's real sitekey) and `NEXT_PUBLIC_SUPABASE_URL` is `https://<project ref>.supabase.co`; the production build refuses otherwise (launch guard)
- [ ] Admin: every Supabase setting of `08-SETUP.md` → "Admin: Supabase settings and owner steps" checked again; Authentication → Sessions time-box 8 hours and inactivity 1 hour (Pro)
- [ ] Admin: Site URL in Supabase changed to `https://shafiqhasancpa.com`; the admin Turnstile widget's hostname list holds the production domain
- [ ] Admin: the Vercel Firewall rate-limit rule per client IP on `POST /admin/session/*`, `/admin/logout` and `/admin/leads/export` is in place (`06-SECURITY.md` → "Admin")
- [ ] Admin: the firm has reviewed the admin's text (`content/admin.json`) and the invite and reset email templates
- [ ] Admin: the live test of the pull request (invite, set password, authenticator, a lead, status, note, export, audit rows, sign-out, three refused attempts) passes on the production domain
- [ ] Every public page meets the performance budget (`00-PERFORMANCE.md` §4) in Lighthouse mobile mode; axe run on every page
- [ ] `npm run build` lists every public route as static
- [ ] `/dev/components` removed or blocked
- [ ] **GitHub repo made private** (it is public during development so the free Vercel plan can deploy it): `gh repo edit IlmulQuran-USA/shafiq-hasan-cpa-pllc --visibility private --accept-visibility-change-consequences`, then confirm deploys still work (Vercel Pro)
- [ ] GitHub repo, Vercel project and Supabase project transferred to the firm's own accounts, together with the Resend and Cloudflare Turnstile accounts (not in the firm's name yet)

## Launch day

- [ ] DNS TTL lowered the day before (300 seconds)
- [ ] Domain added in Vercel; A and `www` records changed. **MX records untouched**
- [ ] Resend SPF and DKIM records added (done for `notify.shafiqhasancpa.com` on 2026-12-09, see `08-SETUP.md`); DMARC: first check whether `shafiqhasancpa.com` already has a `_dmarc` record. Resend's suggested `_dmarc` record was not added. Add one only if none exists, so the firm's existing mail policy is not replaced
- [ ] `CONTENT_MODE=production` set in Vercel's Production environment, then redeploy
- [ ] HTTPS on every page; `http` redirects to `https`
- [ ] 5 to 10 old `.php` addresses land on the right new page
- [ ] A wrong URL shows the 404 page
- [ ] `robots.txt` allows indexing; `sitemap.xml` uses the real domain

## After launch

- [ ] Google Search Console (the firm's account) verified, sitemap submitted
- [ ] Google Business Profile shows the same name, address, phone, website and booking link
- [ ] Performance budget checked again on the production domain (PageSpeed Insights, mobile)
- [ ] Schema checked with the Rich Results Test
- [ ] Search Console's 404 list and Core Web Vitals report watched for 2 to 4 weeks
- [ ] The firm holds ownership of every account and one backup
- [ ] ProSites cancelled only after the new site, the email and the client portal all work (the current portal and newsletter are ProSites / CPA Site Solutions services)
