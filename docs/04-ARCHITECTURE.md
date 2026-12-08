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
| Hosting | Vercel (Pro plan: the Hobby plan is for non-commercial use only) | Preview link on every pull request |
| Booking | Calendly (the firm's account) | Embedded on `/free-consultation` |
| Client portal | The firm's existing portal | Link only |
| Tests | Vitest, Playwright, axe | |
| Code and CI | GitHub private repo, Actions, Dependabot | |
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
│  │  ├─ admin/              ← login, leads inbox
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
│  │  └─ forms/              ← LeadForm (full, short, callback), TurnstileBox
│  ├─ lib/
│  │  ├─ content/            ← JSON loader, Zod schemas, resolve / hide rules
│  │  ├─ supabase/           ← server client, browser client, database.types.ts
│  │  └─ forms/              ← schema.ts (the one lead schema, browser + server), options.ts,
│  │                            limits.ts, bot.ts (honeypot + time), launch-guard.ts, and the
│  │                            server-only env.ts, turnstile.ts, email.ts (Resend), store.ts (leads)
│  ├─ actions/               ← Server Actions: submitLead, updateLead
│  └─ proxy.ts               ← /admin only: CSP nonce + session check
├─ tests/                    ← Vitest (unit) + Playwright (e2e)
├─ CLAUDE.md
├─ DESIGN.md
├─ .env.example
└─ next.config.ts            ← redirects, security headers, public CSP, image cache
```

## Rendering and caching

Rules and reasons: `00-PERFORMANCE.md`. In short:

- `(site)` is fully static and enforced by `ensureStatic = "navigation"` in its layout. Content is loaded with static JSON imports.
- `admin` is dynamic, never cached, and the only place `proxy.ts` runs (`matcher: ["/admin/:path*"]`).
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

## Admin

- `/admin/login`: email + password, then a TOTP code (MFA). No public sign-up; staff are invited from the Supabase dashboard and added to the `staff` table.
- `/admin`: leads list with status filter and CSV export. `/admin/leads/[id]`: one lead, status change, staff note.
- Every view, change and export writes a row to `audit_log`.
- Each page and action checks that the session is at `aal2` and the user is in `staff`. `proxy.ts` does the same check early, but is not the only check.
- The leads list loads 25 rows per page and only the columns it shows. Responses are `Cache-Control: private, no-store`.
- Admin pages use the visitor's own session (publishable key + RLS). The secret key is used only by `submitLead`.

## Environment variables

| Variable | Used in | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | metadata, sitemap | No |
| `CONTENT_MODE` | `preview` (default) or `production` | No |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase clients | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase clients | No |
| `SUPABASE_SECRET_KEY` | `submitLead` only | **Yes** |
| `RESEND_API_KEY` | `lib/forms/email.ts` | **Yes** |
| `LEADS_FROM_EMAIL` | sender address on a domain verified in Resend | No |
| `LEADS_NOTIFY_EMAIL` | where leads are sent (info@shafiqhasancpa.com) | No |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Turnstile widget | No |
| `TURNSTILE_SECRET_KEY` | `lib/forms/turnstile.ts` | **Yes** |
| `NEXT_PUBLIC_GA4_ID` | empty = analytics off | No |

For local work and CI, Cloudflare's documented testing keys work on any host (`1x00000000000000000000AA` with `1x0000000000000000000000000000000AA` always passes; developers.cloudflare.com/turnstile/troubleshooting/testing/). The production build refuses them.

Local values go in `.env.local` (never committed). Deployed values are set in the Vercel dashboard for Production and Preview. Never run `vercel env pull`: it overwrites `.env.local`.

## npm scripts

`dev`, `build` (runs the content gate first), `lint`, `typecheck`, `test` (Vitest), `e2e` (Playwright), `format`, `content:check`.
