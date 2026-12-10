# 07 · Build plan

Eleven phases. Each ends with a condition that can be checked. Phase 8 depends on the firm, so `10-OPEN-ITEMS.md` goes to the firm on day one.

| Phase | Work | Done when |
|---|---|---|
| 0. Setup | `08-SETUP.md` steps; then the content loader with Zod schemas, `scripts/check-content.ts`, the `content:check` and `prebuild` npm scripts; `(site)/layout.tsx` with `ensureStatic = "navigation"`; Lighthouse CI (`@lhci/cli`) in GitHub Actions with the budget of `00-PERFORMANCE.md` §4 | An empty site opens on a Vercel preview, CI is green (including Lighthouse CI), `npm run content:check` prints the three lists |
| 1. Design system | `DESIGN.md` tokens in `globals.css`, fonts through `next/font`, Button, Card, section label, form fields; a `/dev/components` page showing every component in every state | Every `DESIGN.md` value is a token; no loose hex in the code |
| 2. Global layout | Top bar, sticky header + dropdown, mobile menu + bottom bar, CTA band, footer, search | Matches `wireframes/global.png` on desktop, tablet and phone; no WhatsApp anywhere |
| 3. Pages | All section components and the `SectionRenderer`; Home (12 sections), About, Services + service template, Industries, Contact, Free Consultation, Career, Privacy, Disclaimer, Thank You, 404; `sitemap.ts` and `robots.ts` with the preview and production behaviour of `03-CONTENT.md` (moved from phase 7, owner decision 2026-12-08) | Every page renders from its JSON; missing information shows in yellow in preview mode; every page is static and meets the performance budget; `robots.txt` disallows everything in preview |
| 4. Forms and backend | The 3 form variants, Zod, Turnstile, Resend, Supabase `leads`, redirect to Thank You; the launch guard for the form variables | A test submission arrives by email and is stored in the database (needs the real keys: the live test of the Phase 4 pull request). **Done 2026-12-09:** PR #9 merged; in the live test from https://dev.shafiqhasancpa.com all three forms sent a real email through Resend and stored a row in `leads` |
| 5. Admin | Login + MFA, leads list, status, notes, CSV export, audit log | No lead can be read without MFA. **Done 2026-12-10:** PR #10 merged and the migration applied; the live test on https://dev.shafiqhasancpa.com/admin passed: the invite email through Resend SMTP, choosing a password, the authenticator set-up, the leads list, a status change, the filter, the CSV export, the audit log, sign-out, a wrong password and a wrong code refused, and the password reset (a reused password refused) |
| 6. Security | CSP, rate limit, RLS tests, dependency audit, secret scan | Every row of `06-SECURITY.md` passes. **Done 2026-12-10:** PR #11 merged. Owner steps done the same day: GitHub secret scanning, push protection and Dependabot security updates on; `core.hooksPath` set; all three forms passed the live test on https://dev.shafiqhasancpa.com with the hostname and action check; reading `leads`, `audit_log` and `staff` with the publishable key returns 401; `www.shafiqhasancpa.com` added to both Turnstile widgets; the Vercel Toolbar off; the firewall rule "POST limit per IP" (20 per 60 seconds per IP) published in log mode. Still open: switching that rule from log to 429 after one or two days (`09-LAUNCH-CHECKLIST.md`) |
| 7. SEO, speed, accessibility | Metadata, schema, redirect tests, a full Lighthouse pass on every page with real photos, axe (sitemap and robots: built in phase 3) | Every page has its own title and description; every page meets the budget of `00-PERFORMANCE.md` §4; axe shows zero serious issues |
| 8. Information and approval | Remaining TODO values, photos, written approval of the 21 review sections | `CONTENT_MODE=production npm run content:check` passes |
| 9. Launch | Domain, DNS, email DNS, redirect tests, Search Console | `09-LAUNCH-CHECKLIST.md` complete |
| 10. Handover | All accounts owned by the firm, documents, backup | The firm can log in and see a lead by itself |

Speed is checked in every phase, not only in phase 7: a page that misses the budget is not done.

Rules for every phase: `CLAUDE.md` §0 and §3 (plan → build → review → browser QA → checks → finish), one branch and one pull request per piece of work.

Delete `/dev/components` (or block it in production mode) before launch.
