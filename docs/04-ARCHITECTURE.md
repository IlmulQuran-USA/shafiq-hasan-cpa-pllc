# 04 · Architecture

## Stack

| Layer | Tool | Notes |
|---|---|---|
| Framework | Next.js 16, App Router, TypeScript strict | Node.js 20.9 or newer. `proxy.ts` replaces `middleware.ts` in Next.js 16. Cache Components and Partial Prefetching are on (`next.config.ts`) |
| UI | Tailwind CSS, shadcn/ui, Lucide icons | Tokens from `DESIGN.md` |
| Content | JSON files in `content/` + Zod schemas | See `03-CONTENT.md` |
| Forms | React Hook Form + Zod + Server Actions | One schema validates in the browser and on the server |
| Spam protection | Cloudflare Turnstile + honeypot + time check | No picture puzzle |
| Email | Resend | Sends each lead to the firm's inbox |
| Database and login | Supabase: Postgres, Auth, MFA, RLS | See `05-DATABASE.md` |
| Hosting | Vercel, team shcpausa-2077, **Hobby** plan at launch (owner, 2026-12-16). Vercel's Fair Use Guidelines require Pro for commercial use; the owner knows it, the fallback is one month of Pro (`10-OPEN-ITEMS.md`) | Preview link on every pull request. The live address is https://www.shcpausa.com; the old domain redirects to it (`next.config.ts`) |
| Booking | None for now (the firm gave no link, Q26, 2026-12-13) | The booking section is ready if a link comes later |
| Client portal | The firm's existing portal | Link only |
| Tests | Vitest, Playwright, axe | |
| Code and CI | GitHub, `shcpausa/shafiq-hasan-cpa-pllc` (a personal account since 2026-12-16, not an organization: Vercel's Hobby plan does not deploy a private repository owned by an organization), Actions, Dependabot | Public during development, private at launch (`runbooks/launch.md` B7) |
| Package manager | npm | `package-lock.json` is committed |

## Folder structure

```text
shafiq-hasan-cpa-pllc/
├─ content/                  ← all text (site.json, pages/**/*.json)
├─ docs/                     ← these documents
├─ public/images/photos/     ← the firm's photos (exact file names from the content files)
├─ scripts/
│  └─ check-content.ts       ← content gate
├─ supabase/migrations/      ← database schema (SQL)
├─ src/
│  ├─ app/
│  │  ├─ (site)/             ← 16 public pages + layout (ensureStatic = "navigation")
│  │  ├─ admin/              ← (sign-in)/ login, confirm, set-password; (protected)/ dashboard,
│  │  │                         leads, one lead, audit, activity, visitors, team, settings;
│  │  │                         session/[step] and logout routes
│  │  ├─ v/route.ts          ← the visit counter's endpoint (Stage 6)
│  │  ├─ cron/daily/route.ts ← the daily job, for Vercel Cron only (Stage 8)
│  │  ├─ layout.tsx          ← fonts, metadata, schema
│  │  ├─ not-found.tsx
│  │  ├─ sitemap.ts
│  │  ├─ robots.ts
│  │  ├─ icon.svg
│  │  └─ opengraph-image.png
│  ├─ components/
│  │  ├─ ui/                 ← shadcn components
│  │  ├─ layout/             ← TopBar, Header, MobileMenu, MobileBar, CtaBand, Footer, Search
│  │  ├─ sections/           ← one component per section type + SectionRenderer
│  │  ├─ forms/              ← LeadForm (full, short, callback), TurnstileBox
│  │  └─ admin/              ← sign-in forms, lead form, export button, shell (admin only)
│  ├─ lib/
│  │  ├─ content/            ← JSON loader, Zod schemas, resolve / hide rules
│  │  ├─ supabase/           ← server clients (forms: secret key; admin: the staff session), database.types.ts
│  │  ├─ admin/              ← access, guard, routing, cookies, csp, origin, http, auth-steps,
│  │  │                         csv, format, env, text (admin.json)
│  │  ├─ visits/             ← the visit counter (server-only, except source.ts for the beacon)
│  │  ├─ jobs/               ← the daily job: env.ts, daily.ts (server-only)
│  │  └─ forms/              ← schema.ts (the one lead schema, browser + server), options.ts,
│  │                            limits.ts, bot.ts (honeypot + time), launch-guard.ts, and the
│  │                            server-only env.ts, turnstile.ts, email.ts (Resend), store.ts (leads)
│  ├─ actions/               ← Server Actions: submitLead, updateLeadAction
│  └─ proxy.ts               ← /admin only: CSP nonce + session check
├─ tests/                    ← Vitest (unit) + Playwright (e2e)
├─ vercel.json               ← the daily job's schedule (Vercel Cron)
├─ CLAUDE.md
├─ DESIGN.md
├─ .env.example
└─ next.config.ts            ← redirects, security headers, public CSP, image cache
```

## Rendering and caching

Rules and reasons: `00-PERFORMANCE.md`. In short:

- `(site)` is fully static and enforced by `ensureStatic = "navigation"` in its layout. Content is loaded with static JSON imports.
- `admin` is dynamic, never cached, and the only place `proxy.ts` runs (`matcher: ["/admin/:path*"]`, which also matches `/admin` itself). Its root layout calls `await connection()`, so every admin page is rendered per request with the proxy's CSP nonce.
- Server Actions run only on form submit and admin changes.

## How a form submission flows

1. The visitor fills a form. The browser validates with the Zod schema and gets a Turnstile token.
2. The Server Action `submitLead` (`src/actions/submit-lead.ts`) runs on the server:
   1. honeypot `website` filled, or sent under 3 seconds after the form appeared (a duration measured in the browser, so a wrong clock on the visitor's computer does not matter) → pretend success, store nothing;
   2. Zod validation with length limits → on failure return field errors;
   3. verify the Turnstile token with Cloudflare → on failure return an error;
   4. send the email to `LEADS_NOTIFY_EMAIL` through Resend;
   5. insert the row into `leads` with the Supabase secret key;
   6. redirect to `/thank-you`.
3. If step 4 succeeds and step 5 fails, the visitor still sees success and the failure is logged without the lead's contents. If step 4 fails, still try step 5, and show the visitor an error with the phone number only when both fail.

The email is first because Supabase's free plan pauses a project after a week without activity; the lead must reach the firm even when the database is down.

Details of the Phase 4 build:

- The form's JavaScript (React Hook Form, `zod/mini`, the form) is a client component rendered only by the lead form section, so it is part of the first load only on `/`, `/contact` and `/free-consultation`. The pages stay static.
- The Turnstile script is added when the visitor focuses or touches the form, or scrolls it into view, never on page load; its 65px box is reserved. A token is single-use: after any answer from the server the widget is reset.
- Every text the form shows comes from `content/site.json` (`forms.labels`, including `errors`, `error_summary`, `sending`, `verify_failed`, `send_failed`); the server returns error codes, never text. The email to the firm uses `forms.email` and the field labels.
- The Home and call-back forms have one Name field; it is stored in `leads.first_name` (the table's required name column).
- Automated tests never reach the real services: unit tests mock the modules at the boundary (`tests/unit/forms/`); e2e answers Cloudflare, Resend and Supabase from a preload in the test server (`tests/e2e/stubs/outside-services.mjs`) and Turnstile in the browser from a stand-in script.
- The admin's e2e tests use a stand-in for Supabase Auth and the admin's database functions (`tests/e2e/stubs/supabase-admin.mjs`), which signs real ES256 tokens, so `getClaims()` really verifies them. They reach the admin through a small HTTPS proxy (`tests/e2e/stubs/tls-proxy.mjs`, port 3443), because WebKit outside macOS never sends a Secure cookie over http. The database rules themselves are tested on PGlite locally and on the real Supabase image in CI (`tests/db/`).

## Admin

Routes: `02-SITE-STRUCTURE.md`. Database side: `05-DATABASE.md`. Security side: `06-SECURITY.md`.

**Sign-in (owner decisions D1, D2, D5).**
- `/admin/login` shows the step the session is at: email + password (with the admin's own Turnstile widget, which Supabase Auth verifies), then first-time authenticator set-up (QR code and key) or the 6-digit code. No public sign-up: an owner invites people from the Team page (admin v2 Stage 5; before it, from the Supabase dashboard).
- Invitation and reset emails link to `/admin/auth/confirm?token_hash=…&type=invite|recovery`. Opening the link (GET) uses nothing, so a mail scanner cannot spend it; the page's button POSTs and only then is the token verified. Then `/admin/set-password` (12 characters at least; after a reset, the 6-digit code first if an authenticator is set up).
- Each form posts to `POST /admin/session/<step>` (a route handler in `src/app/admin/session/[step]/route.ts`, not a Server Action) and gets JSON back: an error to show, or `go` (where to go next). The browser then loads that address with a full page load, so the next page is rendered with the new cookies. The forms also work as plain HTML forms before the JavaScript has loaded (the `data-ready` marker tells the tests when it has). Why not Server Actions: a Server Action that sets cookies re-renders the page in the same answer, still with the old cookies, and the staff member saw a "This page couldn't load" flash.
- Sign-out: `POST /admin/logout` (a plain form), which signs the session out in Supabase (`scope: "local"`, so the database refuses that session at once) and answers 303 to `/admin/login?notice=signed-out`.

**Session.** `@supabase/ssr` with the publishable key; the cookie is HttpOnly, Secure, `SameSite=Strict`, `Path=/admin`, 8 hours (`src/lib/admin/cookies.ts`). A sign-in lasts 8 hours from the password step, also across token refreshes: the earliest time in the token's `amr` list counts (`src/lib/admin/access.ts`), and the database checks the same 8 hours on the session row. `proxy.ts` refreshes the session (once per request, and only there) and verifies it with `getClaims()`.

**Who may see what.** `readAccess()` (`src/lib/admin/access.ts`) gives one of: signed out, expired, needs the code, needs the set-up, no access (not in `staff`), staff. Since Stage 5 it asks the database `admin_me()` at every level, so the firm's sign-in rule decides (plan E2): at `aal1` the site lets in only a staff member with no authenticator while the rule is Optional, and only when the database says so too. `proxy.ts` redirects early; every page (`requireStaffPage()`), the action and each route handler (`staffOrNull()`) checks again (`src/lib/admin/guard.ts`); the database checks a third time inside every function. If Supabase does not answer, the pages show "not available right now" (`error.tsx`) with no data and no details.

**Leads.**
- `/admin` is the Dashboard (Stage 7). `/admin/leads`: the list with search, filters, views, sorting and page sizes (Stage 3). `/admin/leads/[id]`: every field, the person, follow-up, status with outcome, the notes and contact log, and the lead's history, read in the same database call that logs the view. `/admin/audit`: the whole log, 50 rows a page, with filters, the record check and "Compare a fingerprint". (The Phase 5 list, lead form and single staff note were replaced in Stage 3; their database functions were dropped in Stage 8.)
- Export: `POST /admin/leads/export` (the button sends the current status filter) answers a CSV file: UTF-8 with a byte-order mark, CRLF line ends, every cell quoted, the lead's id first, Received as `2026-12-09 14:03` in Central time, a cell that starts with `= + - @`, a tab or a carriage return gets a leading `'` (owner decision D6). The route checks `Origin` and `Sec-Fetch-Site` itself (`src/lib/admin/origin.ts`).
- Every list view, lead view, export and audit view writes an `audit_log` row in the same transaction as the read; every change is logged by a trigger.
- Admin pages use the signed-in staff member's own session (publishable key + RLS). The secret key is used by `submitLead` and, since Stage 5, by the Team page's Auth calls only (`src/lib/team/auth-admin.ts`, imported by `src/actions/team.ts` alone; `06-SECURITY.md`).

**Team and settings (admin v2 Stage 5).**
- `/admin/team` (owners): everyone on the team and everyone who was, with role, authenticator, last sign-in and state, and per person the changes that apply (role, reset the authenticator, remove, block sign-in again, restore, send the invitation again, withdraw it). Each change is a dialog (`src/components/admin/team-dialogs.tsx`) that posts to the Server Action `teamAction` (`src/actions/team.ts`); success reloads the page with its message (`?done=`).
- `/admin/settings` (everyone): the password (a current code, then the new one twice), one's own authenticator (off with a current code, only for staff while the rule is Optional; on through `/admin/settings/authenticator`), and for owners the firm's sign-in rule with the warning and the tick box (`src/actions/settings.ts`).
- The protected layout adds Team and Settings to the menu, the idle sign-out (`src/components/admin/idle-guard.tsx`: a warning at 58 minutes, the sign-out at 60, shared across the browser's admin tabs through `localStorage`) and, for staff signed in without an authenticator, the reminder (`src/components/admin/mfa-nudge.tsx`; "Remind me next week" sets a 7-day cookie on `/admin`).
- Responses are `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`.

**The daily job (admin v2 Stage 8).** `vercel.json` asks Vercel Cron for `GET /cron/daily` once a day at 13:00 UTC (on Hobby, some minute of that hour: about 7 to 9 am Central). The route (`src/app/cron/daily/route.ts`) takes the token from `Authorization: Bearer …` (Vercel's `CRON_SECRET`, never read by the app), and `src/lib/jobs/daily.ts` calls `run_daily_job` with the publishable key: the database checks the token's SHA-256, deletes the earlier days' visitor codes and salts, and on a Monday hands back the two chains' newest entry numbers and fingerprints. The job then emails them through Resend (`CHAIN_HEAD_EMAIL`, with the day as the idempotency key) and marks the day (`daily_job_email_sent`). An unknown token gets a bare 404; a failure is 500 with a logged code. Nothing about it is cached, and no public page changes. Runbook: `docs/runbooks/daily-job.md`.

**Audit log: compare a fingerprint (Stage 8).** Under "Compare a fingerprint" an owner enters an entry and/or a note number (a GET form); the page calls `admin_chain_entry` (logged) and shows the stored fingerprints, to compare with a Monday email.

## Environment variables

| Variable | Used in | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | metadata, sitemap | No |
| `CONTENT_MODE` | `preview` (default) or `production` | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase clients (forms and admin); the production build requires `https://<project ref>.supabase.co` | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the admin's Supabase client (read per request in `src/lib/admin/env.ts`) | No |
| `SUPABASE_SECRET_KEY` | `submitLead`, and the Team page's Auth calls (`src/lib/team/auth-admin.ts`) | **Yes** |
| `RESEND_API_KEY` | `lib/forms/email.ts` | **Yes** |
| `LEADS_FROM_EMAIL` | sender address on a domain verified in Resend | No |
| `LEADS_NOTIFY_EMAIL` | where leads are sent (info@shcpausa.com, the firm's answer Q48) | No |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile widget | No |
| `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY` | the admin sign-in's own Turnstile widget (its secret is set in Supabase, not here) | No |
| `TURNSTILE_SECRET_KEY` | `lib/forms/turnstile.ts` | **Yes** |
| `NEXT_PUBLIC_GA4_ID` | empty = analytics off | No |
| `CHAIN_HEAD_EMAIL` | the address of the Monday record email (`src/lib/jobs/env.ts`, the daily job only). A production build refuses to run without it (launch guard, `src/lib/forms/launch-guard.ts`, owner decision 2026-12-13); if it is removed later, the job still deletes the old visitor codes and logs that the email is not configured | No |
| `CRON_SECRET` | **Vercel's** variable: Vercel sends it with each cron call. The app never reads it; the database keeps its SHA-256 (`private.job_token`). Production only (`docs/runbooks/daily-job.md`) | **Yes** |
| `VISIT_TOKEN` | the visit counter's `/v` route only (`src/lib/visits/env.ts`); the database keeps only its SHA-256. Needed in Production once `analytics.visit_counter` is `"on"` (the production build refuses it missing then) | **Yes** |

For local work and CI, Cloudflare's documented testing keys work on any host (`1x00000000000000000000AA` with `1x0000000000000000000000000000000AA` always passes; developers.cloudflare.com/turnstile/troubleshooting/testing/). The production build refuses them.

Local values go in `.env.local` (never committed). Deployed values are set in the Vercel dashboard for Production and Preview. Never run `vercel env pull`: it overwrites `.env.local`.

## npm scripts

`dev`, `build` (runs the content gate first), `lint`, `typecheck`, `test` (Vitest), `e2e` (Playwright), `format`, `content:check`.

## Admin world map (Admin v3)

The Dashboard and the Visitors page show visitors by country on a world map. It is admin-only; no public page carries it (`tests/e2e/admin-scope.spec.ts`).

- **Source:** Natural Earth 1:50m Cultural Vectors, Admin 0 – Countries, through the `world-atlas` package (2.0.2, `countries-50m.json`; `MAP_SCALE=110m` gives the coarser set). Natural Earth is **public domain** (https://www.naturalearthdata.com/about/terms-of-use/): no permission and no credit are required.
- **Script:** `scripts/world-map.mjs` (`npm run map:build`) reads it with dev dependencies only (`topojson-client`, `d3-geo`, `i18n-iso-countries`, all pinned). It:
  - leaves out Antarctica;
  - projects to Equal Earth, 960 wide (d3 clips at the antimeridian);
  - simplifies in the map's own units: points rounded to half a unit, a point under 1 unit from the last one dropped, a point within 0.3 of the straight line between its neighbours dropped, and islets under 1.5 square units left out. Every country keeps its largest part, so a small country is still on the map. A country whose parts all round to nothing at this size (about 50: Singapore, Malta, Vatican City, many islands) is drawn as a diamond 3 units across at its centre, so it can be shaded and reached by keyboard. Rings with no area are left out;
  - writes `src/lib/admin/world-map.ts`: one path per country (relative commands, which compress well) with its ISO 3166-1 alpha-2 code and a tooltip point (the centroid of its largest part). One shape per code: Natural Earth splits a few countries into several features (Australia and Ashmore and Cartier Islands share 036), and these are merged. 238 shapes; `tests/unit/admin/world-map.test.ts` checks each code once and no shape of zero size.
- **Delivery:** `src/lib/admin/world-map.ts` imports `"server-only"`. The page, a server component, passes the shapes to the map, a client component with no state. So the data is in the admin page's HTML, never in a browser bundle. The module is about 60 KB, 18 KB gzip; the map's markup is about 16 KB gzip. The paths are in the HTML twice (the SVG and React's data), so the map adds about 32 KB gzip to the page, inside the 45 KB budget.
- **No outside request:** no tiles, no map service, no font. The map obeys the admin's nonce CSP: attributes and classes only, no `style` attribute.

