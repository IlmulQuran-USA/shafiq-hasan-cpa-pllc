# 06 · Security

The site's strongest protection is what it does not hold: no tax documents, no SSN, no files. Only contact details from the forms reach it. Every row below is checked before launch (`09-LAUNCH-CHECKLIST.md`).

| Area | Rule |
|---|---|
| Data kept small | No field for SSN, date of birth, home address, bank or tax details, and no file upload. Each form says: "Please do not include Social Security numbers or tax documents." An e2e test checks every form for a file input and for such a field (`tests/e2e/forms.spec.ts`) |
| Client documents | Not stored by this site. Clients use the firm's external portal (`links.client_portal`) |
| HTTPS | HTTPS only, with `Strict-Transport-Security: max-age=31536000`. `includeSubDomains` and preload are decided at the DNS step, once the firm's subdomains (mail, portal) are known |
| Headers | On every path, the admin included (`src/lib/security/headers.ts`, read by `next.config.ts`, unit-tested): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` (the admin sends `same-origin`), `Permissions-Policy: camera=(), microphone=(), geolocation=()`, HSTS. `X-Powered-By` is off (`poweredByHeader: false`). No `Cross-Origin-Opener-Policy`: see "Headers" below. Public pages set no cookie (e2e test) |
| CSP, public pages | A static header from `next.config.ts`, so pages stay static and cached (`00-PERFORMANCE.md`). Exact policy and the accepted risk: "Public CSP" below |
| CSP, `/admin` | Nonce-based, set in `src/proxy.ts`, which matches `/admin/:path*` only (details in "Admin" below). The public policy leaves out `/admin`, so the admin gets exactly one CSP header (e2e test) |
| Caching | Lead data is never stored in a shared cache. Admin responses are `private, no-store`. No cache server holds personal data |
| Forms | Server-side Zod validation (the same schema as the browser, `src/lib/forms/schema.ts`); every select and radio value must be one of the options in `content/site.json`; length limits from `src/lib/forms/limits.ts`, each within the `leads` table's checks (message 2,000 characters; the table allows 5,000); a request body over 64 KB is refused before the action runs (e2e test); Turnstile token verified on the server, for the live site's hostnames and this form's action only ("Forms" below); honeypot field `website`; a form sent in under 3 seconds is dropped. An email address holds none of `? & = % #` (owner decision, Phase 6). Line breaks are removed from everything used in an email header and every value is escaped in the email body |
| Rate limit | Vercel Firewall, per client IP, on **every** `POST` (owner decision D3, Phase 6). On Hobby one rule; on Pro two ("Rate limit" below). Added by the owner in the dashboard |
| Database | RLS on every table; the public has no access; the secret key only in `server-only` code (`05-DATABASE.md`) |
| Admin | Invitation only; public sign-up off; MFA required (`aal2`); a sign-in lasts 8 hours; every view, change and export in `audit_log`; `/admin` is `noindex` and disallowed in `robots.txt`. Details in "Admin" below |
| Secrets | Only in Vercel environment variables and the local `.env.local`. `.env*` is never committed (only `.env.example`). Four layers, "Secrets" below: the Claude Code hook, the git pre-commit hook, gitleaks in CI, and GitHub secret scanning with push protection (**off until 2026-12-10**; on since then) |
| Logging | Never log secrets or the contents of a lead |
| Dependencies | `package-lock.json` committed; CI runs `npm ci`, `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=moderate`; Dependabot alerts and security updates on (security updates since 2026-12-10); `.github/dependabot.yml` with a cooldown. Accepted findings: "Dependencies" below |
| Accounts | GitHub, Vercel, Supabase, Resend, Cloudflare and the domain registrar are all in the firm's name, each with 2FA |
| Email | SPF and DKIM records for Resend, plus DMARC. MX records are not touched |
| Lead retention | The firm decides after how many months a lead is deleted; the Privacy Policy states it (open item) |
| Backups | Daily database backups on Supabase Pro. Code on GitHub |
| Third-party scripts | None beyond Turnstile and the booking embed, and the CSP blocks any other. Google Analytics only if the firm asks, and then the Privacy Policy and the CSP must change |
| Review before launch | The `vulnerability-scanner` and `code-review` skills ran on the whole repo at the end of Phase 6 (2026-12-10; findings in that pull request); run them again before launch. Try to read `leads` with the publishable key and confirm it fails (`09-LAUNCH-CHECKLIST.md`) |

## Public CSP (Phase 6)

The policy, built in `src/lib/security/headers.ts` (`publicCsp()`), sent on every path except `/admin` and below:

```
default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com;
style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self';
connect-src 'self'; frame-src https://challenges.cloudflare.com https://www.google.com [booking origin];
object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
```

- **`frame-src`** is built at build time from `content/site.json`: Turnstile, the map, and the origins of `links.map_embed_url` and `links.booking_url` once they are real `https://` links. A unit test checks that every frame link in the content is allowed.
- **`style-src 'self'`:** no `<style>` element is allowed; only `style=` attributes (`style-src-attr`), which next/image and the real Turnstile widget use.
- **`img-src 'self' data:`:** on phones the banner photo's `<img>` shows a 1×1 data-URI GIF so that phones download no photo (`src/components/sections/banner.tsx`).
- **`frame-ancestors 'none'` and `X-Frame-Options: DENY`:** no page is ever framed, not even by the site itself (the e2e runs found no page that needs it).
- **`'unsafe-eval'`** only under `next dev` (owner decision D12); never in a production build (unit test).
- **No `upgrade-insecure-requests`:** it would break the local HTTP test server; HSTS covers production.
- **Tests:** `tests/e2e/public-csp.spec.ts` opens every public route and the 404 page in Chromium and WebKit at 375 and 1440: exactly one CSP header equal to `publicCsp()`, every other header, no `Set-Cookie`, the page's own code ran, the Turnstile stand-in opened its frame from Cloudflare's host, and zero CSP violations. The forms and the map are sent and opened with zero violations (`forms.spec.ts`, `contact.spec.ts`). On 2026-12-10 the real Turnstile script (Cloudflare's testing sitekey, no stand-in) sent all three forms in both browsers at both widths with zero violations.
- **Speed:** the header is compiled into the build's routes manifest and added by Vercel's CDN; no function runs. Every public route stays static.

### Accepted risk: `'unsafe-inline'` in `script-src` (owner decision D1, 2026-12-10)

**Why.** Next.js writes each page's data as inline `<script>` tags: 35–45 on each public page, 471 different ones across the site. A nonce would make every page render per visit (it breaks priority 1). Hashes change on every build and are not known when `headers()` is read, and one wrong hash leaves a page that never becomes interactive. `experimental.sri` covers only external files. So a static page needs `'unsafe-inline'`.

**What it leaves open.** If an attacker could put HTML into a public page, an inline script in it would run.

**The controls that make up for it.**
- Public pages show only build-time text from `content/`, never anything a visitor sends. React escapes all text.
- Raw HTML cannot reach a public page: ESLint fails the build on `dangerouslySetInnerHTML`, `innerHTML`/`outerHTML`, `insertAdjacentHTML`, `createContextualFragment` and `document.write` anywhere in `src/`, except the one JSON-LD component (`src/components/layout/json-ld.tsx`), whose output escapes `<` (unit tests: `tests/unit/security/no-raw-html.test.tsx`).
- The rest of the policy still blocks every outside script host except Turnstile, every outside `fetch`, image and font, every outside form target, `<base>`, plugins and framing.
- The admin, where lead data is shown, has its own strict nonce policy with `'strict-dynamic'` and no `'unsafe-inline'`.

## Headers

- **No `Cross-Origin-Opener-Policy` (a change from owner decision D10).** It was planned (`same-origin`) and taken out on 2026-12-10. In Playwright's WebKit build, a link from another site into a page that sends it did not load: the admin's invitation and reset links from a mail client failed, and four of four probes failed in WebKit, none in Chromium. The same header added by the test itself (not by the server) loaded, so the cause may be the test browser rather than Safari, which has supported COOP since 15.2; nothing shows that real Safari breaks. But with it the WebKit tests fail, and tests are not weakened. What it would add is small: the site opens no popups, so COOP would only cut the handle that another site's window keeps on a page it opened. To bring it back: add it, check an invitation link from a mail client by hand in real Safari on an iPhone and a Mac, and find a way to run the WebKit tests with it.
- **HSTS `includeSubDomains`:** at the DNS step (`09-LAUNCH-CHECKLIST.md`).

## Forms

The lead forms send since Phase 4; Phase 6 added the checks marked "Phase 6".

- **CSP:** `script-src` and `frame-src` hold `https://challenges.cloudflare.com` (the Turnstile script `…/turnstile/v0/api.js?render=explicit` and its frame). `connect-src 'self'` is enough: the browser talks only to the site (the Server Action is a POST to the page's own address); Resend, Supabase and Cloudflare siteverify are called from the server. `form-action 'self'` covers the `method="post"` fallback.
- **Turnstile hostname and action (Phase 6, owner decision D4):** `verifyTurnstile()` (`src/lib/forms/turnstile.ts`) accepts a token only when siteverify says `success: true`, `hostname` is one of `shafiqhasancpa.com`, `www.shafiqhasancpa.com`, `dev.shafiqhasancpa.com` (the constant `TURNSTILE_HOSTNAMES`), and `action` equals this form's action (`lead-contact`, `lead-home`, `lead-callback`; the widget sends it). Cloudflare's testing keys answer `example.com` and no action, so they can never pass, and there is no switch. Unit tests cover every refused answer; e2e tests show that a testing-key token and another form's token are refused and nothing is sent. A local run with the testing keys against the real Cloudflare can no longer send a form (local runs use the stand-in). The widget's hostname list in Cloudflare must hold the same three hostnames (owner step).
- **Body size:** Server Action requests are limited to 64 KB (`experimental.serverActions.bodySizeLimit` in `next.config.ts`); the largest valid lead is about 3 KB. An e2e test replays a real form request at 70 KB (refused, nothing sent) and at 30 KB (sent).
- **Client IP:** `clientIp()` in `submit-lead.ts` is passed to Cloudflare only. Do not reuse it for rate limits or logs: the fallback `x-forwarded-for` hop can be set by the client when Vercel's edge is not in front; use `ipAddress()` from `@vercel/functions` instead.
- **Variables that must stay unset in Vercel:** `RESEND_DEBUG` (makes the Resend library print error bodies, which can quote the visitor's address), `RESEND_BASE_URL` (sends the API key to another host), `NODE_OPTIONS` (could preload code; the e2e stub uses it in tests only).
- **Preview deployments** have the real keys and accept real leads behind the Vercel login, but the launch guard runs only with `CONTENT_MODE=production`: check by hand that Preview does not hold a Turnstile testing secret.
- **Server-side calls** (no CSP effect, for the WISP and the firewall's outbound view): `https://challenges.cloudflare.com/turnstile/v0/siteverify`, `https://api.resend.com`, and the Supabase project URL (`NEXT_PUBLIC_SUPABASE_URL`, `/rest/v1/leads`).
- **Secrets:** `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY` are read only in `src/lib/forms/env.ts` (the launch guard, `src/lib/forms/launch-guard.ts`, checks only that they are set; `tests/unit/security/secret-key-readers.test.ts` fails on any new reader), imported only by `server-only` modules (`store.ts`, `email.ts`, `turnstile.ts`) that only the Server Action `src/actions/submit-lead.ts` uses. Logs carry short failure codes only (`[submitLead] lead not stored (db:23514)`), never lead contents or keys.
- **Launch guard:** with `CONTENT_MODE=production` the build is refused while a form variable is missing or a Cloudflare Turnstile testing key is set (`src/lib/forms/launch-guard.ts`, run by the content gate and again by the form section during the build).

## Rate limit (Vercel Firewall; owner decision D3)

**Why every POST.** Next.js runs a Server Action posted to any page, and not only from a request with a `Next-Action` header: a multipart POST that names the action in a form field runs it too (checked 2026-12-10). Any POST to a static page also starts a function on Vercel. No public page takes any other POST, so a rule on the method alone covers every way in. Validation and Cloudflare's siteverify run before a token is known to be good, so without a limit each request costs the site work for free. Turnstile, the honeypot and the 3-second check stay in place; the limit is the extra layer.

**Now, on Hobby (one rate-limit rule allowed):** "POST limit per IP": method `POST`, 20 requests per 60 seconds per IP. First in log mode for one or two days, then answered with 429. 20 leaves room for several staff behind one office address (an admin status change is a POST too); a visitor sends one or two. The steps (dashboard and CLI) are in the Phase 6 pull request and `09-LAUNCH-CHECKLIST.md`.

**At launch, on Pro (two rules replace it):**
- "Admin sign-in POSTs": method `POST` and a path that starts with `/admin/session/`, or is `/admin/logout` or `/admin/leads/export`; 10 per 60 seconds per IP; deny (403) and keep denying for 15 minutes.
- "Other POSTs": method `POST` and none of those paths; 20 per 60 seconds per IP; 429.

Counters are kept per Vercel region, so the real limit is a little looser than the number. Requests the firewall refuses are not billed.

## Secrets

- **Claude Code hook** (`.claude/hooks/secret-scanner.py`): runs before a `git commit` made through the Bash or PowerShell tool. Its `KNOWN_FALSE_POSITIVES` list skips one named rule for one exact file path, never a whole file; add an entry only after checking every match by hand. One entry today: `skills-lock.json`, "Cloudflare API Token" (its five matches are `computedHash` hex digests; checked 2026-12-10).
- **Git pre-commit hook** (`.githooks/pre-commit`, Phase 6): runs the same scanner inside the repository being committed, from any tool, checkout or worktree. It fails closed when Python or the scanner is missing. Turn it on once per clone: `git config core.hooksPath .githooks` (`08-SETUP.md`). Before it, a commit made in another checkout, or through the PowerShell tool, was never scanned.
- **gitleaks in CI** (`.github/workflows/ci.yml`, job `secrets`): gitleaks 8.30.1, download checksum checked, scans every commit of the branch with `--redact`. It catches commits made without either hook. A full-history scan on 2026-12-10 (15 commits) found nothing.
- **GitHub secret scanning and push protection:** this document said "on" before Phase 6, but both were **off**, and so were Dependabot security updates. All three are on since **2026-12-10**. They are free on a public repository; once the repository is private, they need GitHub Team plus the paid Secret Protection add-on (decided at launch, `09-LAUNCH-CHECKLIST.md`). Without it, the two hooks and the CI scan remain.

## Dependencies

- **Dependabot** (`.github/dependabot.yml`): npm and GitHub Actions, weekly, minor and patch updates grouped, at most 5 open pull requests, a 7-day cooldown (30 days for a new major npm version) so a hijacked release is usually pulled before it is offered. Security updates are not held by the cooldown.
- **GitHub Actions** in CI are pinned to full commit SHAs (with the tag as a comment); Dependabot proposes the updates. The `shadcn` CLI, used only for one CSS import at build time, is a dev dependency, so its packages are not in the production tree.
- **CI:** `npm audit --audit-level=high` on everything, and `npm audit --omit=dev --audit-level=moderate`, so any moderate finding in a package that reaches production fails the build.
- **Accepted findings (owner decision D9, 2026-12-10; look again on 2027-03-10 or when `@lhci/cli` releases a new version):** four moderate findings, one chain: `@lhci/cli` 0.16.1 (the latest; a dev tool used only by Lighthouse CI) → `chrome-launcher` 0.13.4 → `rimraf` 3.0.2 → `glob` 7.2.3, advisory GHSA-c6wh-w8c3-cv3g (glob ignores an absolute `ignore` pattern when the folder path holds braces). None of it is bundled or deployed (`npm audit --omit=dev` finds 0); rimraf only deletes Chrome's own temporary folder and passes no `ignore` pattern. npm's only "fix" downgrades `@lhci/cli` to 0.3.3, years old, and forcing a newer glob breaks rimraf 3.

## Admin (Phase 5)

How it is built: `04-ARCHITECTURE.md` → "Admin". Database rules: `05-DATABASE.md` → "Access rules".

- **Three checks, not one.** `src/proxy.ts` redirects early; every page, the action and each route handler check again (`src/lib/admin/guard.ts`); the database checks a third time in every function (`is_staff_mfa()`). There is no setting or variable that turns a check off.
- **Session cookie:** HttpOnly, Secure, `SameSite=Strict`, `Path=/admin`, 8 hours. A sign-in ends 8 hours after the password step, checked by the site (the token's `amr` times) and by the database (the session row's `created_at`), so a stolen refresh token used directly against Supabase stops working too. Sign-out deletes the session row, and the database refuses it at once. The `__Host-` prefix needs `Path=/`, so it does not fit.
- **CSP, `/admin`:** a fresh nonce per request: `default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; style-src 'self' 'nonce-…'; img-src 'self' data:` (the QR code) `; font-src 'self'; connect-src 'self'; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`. `upgrade-insecure-requests` is left out only for a plain `http://` request (the local test server); production is HTTPS only. `'unsafe-eval'` only under `next dev` (`src/lib/admin/csp.ts`, unit-tested).
- **Referrer-Policy `same-origin`** on admin responses (the public pages keep theirs). Under `no-referrer` a browser sends `Origin: null` on a form POST, and Next.js refuses Server Actions without a real Origin.
- **CSRF:** besides `SameSite=Strict`, every admin route handler that takes a POST (`/admin/session/<step>`, `/admin/logout`, `/admin/leads/export`) requires both `Sec-Fetch-Site: same-origin` and an `Origin` equal to the host (`src/lib/admin/origin.ts`). The status form is a Server Action, which Next.js checks the same way. No GET changes data; opening an invitation or reset link uses nothing until its button is pressed.
- **Messages and logs:** a wrong email and a wrong password get the same message; "forgot password" always answers the same. Logs carry the step and a short error code only (`[admin] sign-in failed (unavailable)`), never an email, a code, a token or a lead.
- **A lead's own text is never trusted:** every field renders as plain text; a lead's email becomes a `mailto:` link only when it holds none of `? & = % #` (so it cannot add a hidden Bcc or body; the forms refuse these since Phase 6, the check stays for older rows); the CSV export neutralises formula cells (owner decision D6).
- **Brute force.** Supabase limits sign-in (about 30 per 5 minutes per IP) and code checks (about 15 per minute per IP), but calls made through the site come from Vercel's servers, so those limits count Vercel's address. What protects the admin: the admin Turnstile widget on sign-in and "forgot password" (Supabase checks it), the 12-character password rule, the 6-digit code after the password, invitation-only accounts, and the firewall's POST rule per visitor IP ("Rate limit" above; on Pro, the stricter admin rule).
- **Remaining risk, accepted (owner decision D6, 2026-12-10).** Someone who already has a staff password can skip this site and try 6-digit codes against Supabase's own API directly, from many addresses. Supabase's limit (about 15 a minute) counts per address, so many addresses multiply it, and the Vercel Firewall never sees those requests. The per-account control (Supabase's "MFA verification attempt" hook) needs Supabase's Teams plan or higher, so it is not built, and no counter of wrong codes is kept in this site. The controls: the 12-character password rule (the password is the first wall), Turnstile on sign-in, leaked-password protection on Supabase Pro (launch checklist), and the firm watching Supabase's Auth logs for many failed code checks on one account.
- **Roles (admin v2).** `owner` and `staff`. The Audit log and the Team page are the owner's pages (staff get "Page not found"); every member sees their own entries in My activity and has a Settings page (password; their own authenticator when the rule allows). The website reads the role through `admin_me()` (Stage 5; `admin_whoami()` before); the database checks it again in every owner-only function (`is_owner_mfa()`). The firm always keeps an owner (a database trigger).
- **The record (admin v2).** The audit log is add-only for every role, `postgres` included, and hash-chained, so a row changed or removed by someone who switched the protection off shows on the owner's "Check the record". Names stay in `people` forever.
- **The visit counter (admin v2 Stage 6, plan G).** Off until the firm turns it on (`analytics.visit_counter` in `content/site.json`), after its Privacy Policy says so (G6).
  - `/v` takes one `GET` per page view from the site's own beacon. It is never a `POST`, so the firewall rule that limits POSTs never counts page views. It refuses (with the same empty `204`) anything that is not the beacon's own request: a host that is not the live site, `Sec-Fetch-Site`/`-Mode`/`-Dest` other than `same-origin`/`cors`/`empty`, no `X-Visit: 1`, a `Referer` from elsewhere, a cookie, a known bot or script, or a query that is not exactly the page, the source and the first-visit mark. It answers no CORS preflight and sets no cookie.
  - It calls `record_visit` with the **publishable key** and `VISIT_TOKEN`, never the secret key. The token is read only in `src/lib/visits/env.ts` (`tests/unit/security/visit-token-readers.test.ts`); the database keeps only its SHA-256 and refuses every call without it. A leaked token can only add counts: a day holds at most 16 pages × 13 sources rows and 20,000 people.
  - Stored: per day, page and source, two counts; per day, the number of people. No IP address, browser string, time of day, cookie or identifier. A person is a keyed hash of the address and browser string, salted again in the database with a random salt kept for that day only; the day's hashes and salt are deleted by the first call of the next day (Central time).
  - Logs carry short codes only (`[visits] record failed (http:401)`).
- **The team and the secret key (admin v2 Stage 5, plan D).** Inviting a person and blocking or unblocking a sign-in need Supabase's Auth admin API, which only `SUPABASE_SECRET_KEY` opens. That key equals the owner's account, so:
  - it is read in one more place only, `src/lib/team/auth-admin.ts` (`server-only`), which makes a client per call, keeps no session, never returns the client, and offers three calls: invite, block, unblock;
  - only `src/actions/team.ts` may import that file: an ESLint rule (`eslint.config.mjs`) and `tests/unit/security/secret-key-readers.test.ts` fail on any other importer or reader;
  - every team action runs in this order: the origin, an owner at `aal2`, the fields (Zod), the code when the last one is older than 5 minutes (L2), the database step (which checks all of it again and writes the log row), and only then the Auth call; if the database refuses, the key is never read;
  - logs carry a short code only (`[team] remove: team_remove refused (AD011)`, `[team] block failed (auth:500)`), never an email, a name, a reason or the key.
- **Removing a person.** Their `staff` row and every session go in the same transaction as the log row, so an open browser is refused on its next request. The block in Supabase Auth (a ban, the account is never deleted) is the second lock; if it fails, the Team page says so and offers "Block sign-in" again, and the failure is in the Audit log.
- **The firm's sign-in rule (E).** `required` by default: everyone signs in with a password and a 6-digit code. Under `optional`, only a staff member who has no authenticator may sign in with the password alone; an owner, and anyone who has set one up, always needs the code. The rule is in `is_staff_mfa()`, read on every call. Changing it shows the FTC Safeguards Rule warning, needs the box ticked and a fresh code, and is logged. Under `optional`, the Team page counts the people without an authenticator and those people see a weekly reminder (L11).
- **Idle sign-out (L3, agreed as 60 minutes).** After 58 minutes without a click, tap, key or scroll in any admin tab of the browser, a dialog warns and counts down; at 60 the session ends on the server (`/admin/logout`) and the sign-in page says why. The 8-hour limit still applies on top.
- **Lost phone:** `docs/runbooks/lost-phone.md` (no recovery codes; owner decision D4). Since Stage 5 an owner resets an authenticator on the Team page.
- **Tests:** unit (`tests/unit/admin/`), the database rules as each role (`tests/db/`), and e2e in Chromium and WebKit at 375 and 1440 through an HTTPS proxy (`tests/e2e/admin-*.spec.ts`), including invitation and reset from another site, three refused attempts, the CSP (no violation on any admin page; exactly one CSP header), and a check that no admin file, style or script reaches a public page (`tests/e2e/admin-scope.spec.ts`).

## The firm's own duty

Under the FTC Safeguards Rule, tax and accounting professionals in the United States must keep a written information security plan (WISP); IRS Publication 5708 gives a template. This site stores leads, and four outside services touch that data (Vercel, Supabase, Resend, Cloudflare). Tell the firm so it can add them to its WISP. Writing the WISP is the firm's job, not this project's, and this note is not legal advice.
