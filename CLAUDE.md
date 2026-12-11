# CLAUDE.md — shafiq-hasan-cpa-pllc

Next.js website for **Shafiq Hasan CPA PLLC**, a licensed CPA firm in Richardson, Texas.
It replaces the firm's old ProSites site at https://www.shafiqhasancpa.com. Two jobs: build trust, and bring in Free Consultation requests.
This is an American CPA firm's website. Three standards, always: superfast, secure, professional.

---

## 0. PRIORITY 1 — SUPERFAST, CACHED EVERYWHERE

The site must be superfast on phones and computers. Speed is the first priority in every decision. Only the security rules (§5) and the content rules (§4) outrank it. Full rules: `docs/00-PERFORMANCE.md`. Read it before any work.

- **Every public page is static.** `src/app/(site)/layout.tsx` exports `ensureStatic = "navigation"`, so the build fails if a public page reads request data or uncached data. Never remove or weaken that line.
- **No public page touches the database or runs server code on a visit.** Content comes from static JSON imports. Only form submissions (Server Actions) and `/admin` run on the server.
- **One agreed exception, the visit counter (admin v2 Stage 6, `docs/admin-v2-plan.md` G).** When the firm's setting `analytics.visit_counter` is `"on"`, every public page carries `<VisitBeacon/>` (a client component that renders nothing) and sends one `GET /v` after the page has loaded and the browser is idle. `/v` (`src/app/v/route.ts`) is the only public route that runs server code on a visit and answers `no-store`; no page changes, and nothing waits for it. With the setting `"off"` (the default) no beacon is rendered and `/v` writes nothing. Nothing else may use this exception.
- **Cache at every layer:** build output, Vercel CDN, browser (hashed assets, images 31 days), client navigation (prefetched route shells, always `<Link>`), server functions (`"use cache"`), and the built-in server cache on localhost. Never add `no-store` or `private` to a public route.
- **Lead data is never cached** in any shared cache. Admin pages are `private, no-store`. No Redis or other cache server unless `docs/00-PERFORMANCE.md` §2 says the time has come, and then only after asking the owner.
- **`src/proxy.ts` matches `/admin/:path*` only.** Public requests never pass through it.
- **Images** through `next/image` with dimensions and `sizes`; one preloaded image at the top of a page, the rest lazy. **Fonts** through `next/font` only. **JavaScript:** Server Components by default, `"use client"` only for the menu, dropdown, search and forms; no extra libraries; Turnstile and the booking calendar load late.
- **Budget on every public page (Lighthouse mobile):** Performance ≥ 95, LCP ≤ 2.0 s, CLS ≤ 0.05, TBT ≤ 150 ms. A page over budget is not done. Fix the cause; never raise the budget.

---

## 1. Source of truth (highest first)

1. `content/site.json` and `content/pages/**/*.json` — every word and business fact on the site.
2. `docs/01-PROJECT.md` — scope, confirmed facts, owner decisions. `docs/10-OPEN-ITEMS.md` — what is still unknown.
3. `docs/00-PERFORMANCE.md` — speed and caching rules (priority 1). `docs/02-SITE-STRUCTURE.md` — routes, sections, forms. `docs/03-CONTENT.md` — content rules and the launch gate.
4. `DESIGN.md` — tokens and visual rules.
5. `docs/04-ARCHITECTURE.md`, `docs/05-DATABASE.md`, `docs/06-SECURITY.md` — how it is built and protected.
6. `docs/handoff/` — the firm's original package (structure notes, checklists, image rules, wireframes, design briefs). Reference. Where it disagrees with 1–5 (it still shows WhatsApp and an old address question), 1–5 win.
7. `docs/old-site/` — a text record of the old live site. Reference only. Never copy text from it.
8. Skill output (Impeccable, taste, web-design-guidelines, ui-ux-pro-max) — advisory only. If a skill suggestion contradicts 1–5, keep 1–5.

If `AGENTS.md` exists in the root (create-next-app writes it), follow it for Next.js version specifics.
Build order and "done" conditions: `docs/07-BUILD-PLAN.md`.

---

## 2. Before any work

- Read `docs/00-PERFORMANCE.md` first, every time. Then the docs for the area you touch: UI → `DESIGN.md` + `docs/02-SITE-STRUCTURE.md` + the wireframe in `docs/handoff/design/wireframes/`; forms or data → `docs/05-DATABASE.md` + `docs/06-SECURITY.md`.
- If a fact is missing, it stays a `{{TODO: ...}}` marker. If a decision is missing, stop and ask. Do not guess.
- Check `src/components` before creating a new component.
- Build mobile-first at 375, then 1440.
- The wireframes are a draft, not the final design. They show what belongs on a page, not how it must look. Build every page to the standard of a leading US CPA firm website: clear value proposition and one main call to action on the first screen, phone number one tap away, trust signals near the top (license, credentials, experience, rating, real reviews), services, who the firm serves, how working together goes, the owner with a real photo, service area, FAQ, an easy contact form with address, hours and directions, the client portal link, privacy and disclaimer. If a standard element has no content yet, do not invent it: list it as a gap and add it to docs/10-OPEN-ITEMS.md.

---

## 3. Workflow per page or feature

1. **Plan** — list the sections (from the page's JSON), every state, the files you will touch, and which parts need `"use client"` and why. Wait for approval on new pages.
2. **Build** — tokens only from CSS variables; no hard-coded hex, font sizes or shadows outside `DESIGN.md`.
3. **Review** — `/impeccable critique`, then the `web-design-guidelines` skill on the changed files.
4. **Browser QA (Playwright MCP)** — open `http://localhost:3000/<route>` at 375 and 1440. Screenshot, check that everything the page's content file calls for is present (the wireframe is a content checklist, not a pixel target), click every button and link, tab through for focus order, check nothing overflows or overlaps. Fix before continuing.
5. **Checks** — `npm run lint`, `npm run typecheck`, `npm run test`, `npm run content:check`, `npm run build` (the build must list every public route as static). Then Lighthouse in mobile mode on the page: it must meet the budget in §0. Put the scores in the pull request.
6. **Finish** — `/impeccable polish`; for forms also `/impeccable harden`. Work on a branch and open a pull request. Do not push to `main`.
   - **Detector, once per phase:** after polish and before opening the pull request, run the Impeccable detector by hand on the UI files the phase changed (`.claude/skills/impeccable/scripts/impeccable detect $(git diff --name-only main...HEAD -- '*.tsx' '*.css')`), fix real findings, and list what it reported in the pull request. The automatic design hook stays off.

**Done** = all states built (default, hover, focus-visible, active, disabled, loading, error, empty), checks green, performance budget met, screenshots at 375 and 1440 reviewed.

---

## 4. Content rules (legal risk)

- All visible text comes from `content/`. Never hard-code copy in components.
- Never invent or reword business facts, prices, reviews, statistics, credentials, team members, or tax and legal statements.
- Never copy text from `docs/old-site/`. Do not carry over its guarantees, prices or tax-outcome claims.
- Never set `"reviewed": true`. Only the firm approves a section, in writing.
- A value of `"NONE"` means the firm does not have that thing: render nothing for it.
- Never bypass or weaken the content gate (`scripts/check-content.ts`, spec in `docs/03-CONTENT.md`).
- No stock or AI image may depict Shafiq Hasan, staff, or the office (`docs/handoff/05-Images-and-Licensing.md`).

## 5. Security rules

- Never add a file upload, or a field for SSN, date of birth, bank or tax details. Tax documents go through the external client portal only (`links.client_portal`). The site does not store client documents.
- Every form: Zod validation on the server, Turnstile token verified on the server, honeypot field `website`, minimum 3 seconds fill time, length limits.
- A lead is emailed through Resend first, then inserted into `leads`. A database failure must not lose the lead or show the visitor an error.
- `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `TURNSTILE_SECRET_KEY` and `VISIT_TOKEN` are used only in files that import `"server-only"`. Never log them, and never log lead contents.
- Every table has RLS. Never add a policy for `anon`. `/admin` requires a staff session at `aal2`; check it in the page or action as well as in `proxy.ts`.
- Public pages get a static Content Security Policy header from `next.config.ts`; `/admin` gets a nonce-based one from `proxy.ts` (`docs/06-SECURITY.md`).
- Database changes go in a new file under `supabase/migrations/`. Never edit an applied migration.
- Do not add analytics, trackers, or third-party scripts without being asked.

## 6. Design rules

- Follow `DESIGN.md` exactly: primary blue `#005CA1`, CTA orange `#FF7E27` with dark text `#102A43`, light background `#F3F8FC`. Fonts: Lato (headings, menu) and Source Sans 3 (body) through `next/font`.
- No sliders, countdown timers, or animated "0+" counters. One primary button per section. Buttons are at least 48px tall.
- **The firm has no WhatsApp.** Never add a WhatsApp link, button, icon or contact option, even where the handoff docs, briefs or wireframes show one. Top bar: phone and email. Mobile bottom bar: Call, Email, Free Consult. Preferred contact options: Phone, Email, Zoom.
- Show the fax number (`business.fax`) in the footer and on the Contact page.
- Show `business.credentials` as text. Do not use AICPA or Intuit logo images until the firm supplies its official badge files.
- Do not change branding, wording or visual design unless asked.

---

# Frontend Design Engineering Rules (Score 98/100 Pipeline)

1. DESIGN SYSTEM GROUNDING (DESIGN.md):
   - Always read `./DESIGN.md` before creating or modifying any UI component.
   - Strictly enforce the exact hex colors, typography scale, spacing tokens, border radius, and shadow tokens defined in `./DESIGN.md`.

2. ANTI-SLOP GOVERNANCE (Impeccable & Taste-Skill):
   - Never use generic purple-to-blue gradient text headlines.
   - Never place emoji icon tiles above feature headings; use clean SVG icons instead.
   - Run `/impeccable audit` and `/impeccable polish` across COMPONENTS, TYPOGRAPHY, and BACKGROUND layers.
   - Respect calibrated Taste parameters: BOLD (Design Variance), MOTION (Motion Intensity), and DENSITY (Visual Density).

3. UX & ACCESSIBILITY AUDIT (Vercel Web Design Guidelines):
   - Every interactive button or close icon must have a minimum hit target of 24x24px (44x44px on mobile touch targets).
   - Never disable browser zoom (`user-scalable=no` or `maximum-scale=1` is strictly forbidden).
   - Every async form submission or action button must display an explicit `<Spinner />` loading state while pending.

4. CLOSED-LOOP BROWSER QA (Microsoft Playwright MCP):
   - After building or updating any page, open the live localhost URL using Playwright MCP.
   - Click interactive buttons, take a real browser screenshot (`take_screenshot`), verify that no close (`X`) button or CTA overflows its card or overlaps text, and fix all visual bugs before completing the task.
