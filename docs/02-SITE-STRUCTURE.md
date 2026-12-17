# 02 · Site structure

Based on `docs/handoff/01-Site-Structure.md`, adapted to Next.js and to the owner's decisions (no WhatsApp, fax shown). URLs have no trailing slash.

## Routes

| Page | URL | Route file (inside `src/app/`) | Content file (inside `content/`) |
|---|---|---|---|
| Home | `/` | `(site)/page.tsx` | `pages/index.json` |
| About | `/about` | `(site)/about/page.tsx` | `pages/about.json` |
| Services | `/services` | `(site)/services/page.tsx` | `pages/services.json` |
| 5 service pages | `/services/<slug>` | `(site)/services/<slug>/page.tsx`, one file per service, each rendering the shared `ServicePage` (`src/components/pages/service-page.tsx`) | `pages/services/<slug>.json` |
| Industries | `/industries` | `(site)/industries/page.tsx` | `pages/industries.json` + `site.json` → `industries` |
| Contact | `/contact` | `(site)/contact/page.tsx` | `pages/contact.json` |
| Free Consultation | `/free-consultation` | `(site)/free-consultation/page.tsx` | `pages/free-consultation.json` |
| Career | `/career` | `(site)/career/page.tsx` | `pages/career.json` |
| Privacy Policy | `/privacy` | `(site)/privacy/page.tsx` | `pages/privacy.json` |
| Disclaimer | `/disclaimer` | `(site)/disclaimer/page.tsx` | `pages/disclaimer.json` |
| Thank You (noindex) | `/thank-you` | `(site)/thank-you/page.tsx` | `pages/thank-you.json` |
| 404 | any unknown URL | `not-found.tsx` (root; wraps itself in the shared `SiteChrome`, so it has the full header and footer; static, 404 status) | `pages/404.json` |
| Admin sign-in (password, first-time authenticator set-up, 6-digit code, forgot password) | `/admin/login` | `admin/(sign-in)/login/page.tsx` | `admin.json` |
| Invitation or reset link (GET shows a button; only its POST uses the token) | `/admin/auth/confirm` | `admin/(sign-in)/auth/confirm/page.tsx` | `admin.json` |
| New password (after an invitation or a reset) | `/admin/set-password` | `admin/(sign-in)/set-password/page.tsx` | `admin.json` |
| Dashboard (admin v2 Stage 7) | `/admin` | `admin/(protected)/page.tsx` | `admin.json` → `dashboard` |
| Leads (search, filters, views, sorting, page sizes, bulk changes; Stage 3) | `/admin/leads` | `admin/(protected)/leads/page.tsx` | `admin.json` |
| One lead (details, person, follow-up, status and outcome, notes and contact log, history) | `/admin/leads/[id]` | `admin/(protected)/leads/[id]/page.tsx` | `admin.json` |
| Audit log (owners; read only, 50 a page, filters, "Check the record", "Compare a fingerprint" since Stage 8) | `/admin/audit` | `admin/(protected)/audit/page.tsx` | `admin.json` → `audit` |
| Audit log file (owners, POST only; Stage 4) | `/admin/audit/export` | `admin/(protected)/audit/export/route.ts` | `admin.json` |
| My activity (everyone: their own log entries) | `/admin/activity` | `admin/(protected)/activity/page.tsx` | `admin.json` |
| Visitors (the visit counter's counts; Stage 6) | `/admin/visitors` | `admin/(protected)/visitors/page.tsx` | `admin.json` → `visitors` |
| Team (owners: invite, role, remove, restore, reset an authenticator; admin v2 Stage 5) | `/admin/team` | `admin/(protected)/team/page.tsx` | `admin.json` → `team` |
| Settings (password, own authenticator, the firm's sign-in rule for owners; Stage 5) | `/admin/settings` | `admin/(protected)/settings/page.tsx` | `admin.json` → `settings` |
| Set up an authenticator from Settings (Stage 5) | `/admin/settings/authenticator` | `admin/(protected)/settings/authenticator/page.tsx` | `admin.json` → `settings.enrol` |
| CSV export (POST only) | `/admin/leads/export` | `admin/(protected)/leads/export/route.ts` | `admin.json` → `export` |
| Sign-in steps (POST only, JSON answer; `<step>` is `sign-in`, `code`, `enrol`, `forgot`, `confirm` or `set-password`) | `/admin/session/<step>` | `admin/session/[step]/route.ts` | `admin.json` |
| Sign out (POST only) | `/admin/logout` | `admin/logout/route.ts` | none |
| Visit counter endpoint (GET from the site's own beacon, only when `analytics.visit_counter` is `"on"`; answers 204, `no-store`; Stage 6) | `/v` | `v/route.ts` | none |
| Daily job (GET from Vercel Cron only, with Vercel's `CRON_SECRET`; anything else gets a bare 404; `no-store`; Stage 8) | `/cron/daily` | `cron/daily/route.ts` | `admin.json` → `chain_email` |
| Sitemap, robots | `/sitemap.xml`, `/robots.txt` | `sitemap.ts`, `robots.ts` | `site.json` |

Service slugs: `accounting-bookkeeping`, `tax`, `payroll`, `irs-representation`, `business-formation-consulting`. Each has its own static route file (no `[slug]` route), so any other `/services/…` address is the static 404 and runs no server code (owner decision, 2026-12-08). A unit test (`tests/unit/site/service-routes.test.ts`) fails if a content file has no route or a route has no content file. A new service needs: its JSON file, its route file, its slug in `SERVICE_SLUGS` (`src/lib/content/schema.ts`) and its entry in `site.json` → `nav` under Services.

All public pages are static. Only the form Server Actions, `/admin`, `/v` (the visit counter, when on) and `/cron/daily` (once a day, for Vercel Cron) run on the server. `/cron/daily` is never linked, not in the sitemap, and its schedule is in `vercel.json`. `/admin` is `noindex` and disallowed in `robots.txt`.

The admin's text is in `content/admin.json`, outside the public content gate; the firm reviews it like the rest of the site's text. Every admin address except the sign-in pages, the sign-in steps and sign-out needs a staff session with the second factor (`aal2`); without one it leads to `/admin/login`.

## Navigation

- **Menu** (`site.json` → `nav`): HOME · ABOUT · SERVICES ▾ · INDUSTRIES · CONTACT · search icon · **FREE CONSULTATION** (orange button, `nav_button`).
- **Services dropdown:** the 5 service pages, from `nav[].children`.
- **Footer only:** Career, Privacy Policy, Disclaimer, Client Login.

## Parts on every page — `(site)/layout.tsx`

| Part | Content |
|---|---|
| Top bar (desktop) | Left: phone (`tel:` link) and email (`mailto:` link). Right: social links that are real URLs (`links.facebook`, `links.instagram`; `NONE` or TODO shows nothing in production) Client Login (`links.client_portal`, new tab), then Admin Login (`ui.admin_login`, a plain link to `/admin` in the same tab with `rel="nofollow"`, owner 2026-12-16; not in the footer or the phone menu; it prefetches and loads nothing of the admin, `tests/e2e/admin-login-link.spec.ts`) |
| Header | Logo, menu, search, Free Consultation button. Sticky |
| Mobile menu | Menu button opens a full-screen menu with large tap areas |
| Mobile bottom bar | Fixed, phones only: **Call · Email · Free Consult** |
| CTA band | `site.json` → `cta_band`: heading, text, Free Consultation button, Call button. Skipped on pages with `"no_cta": true` (Contact, Free Consultation, Thank You, 404) |
| Footer | `footer.about`, `business.license_line`, `business.credentials`, service links, `footer.quick_links` + Client Login, address, phone, fax, email, hours, "Get directions" (`business.map_link`), copyright with `site.copyright_year`, social links |

The header logo is public/images/brand/shafiq-hasan-cpa-logo-v2.png (the firm's file with its empty margin trimmed, 1009×256; alt = business.name). In the footer (dark background) the firm's white logo, public/images/brand/shafiq-hasan-cpa-logo-white-v2.png, lazy (DESIGN.md §2). The firm name stays visible as text in the copyright line.

## Sections per page

Read from the content files. `[R]` = needs the firm's review. `[H]` = `hide_if_todo`.

| Page | Sections, top to bottom |
|---|---|
| Home | hero · stats · text[R] · split[R] · cards · icon_grid · steps[R] · features[R] · states[R] · faq[R] · contact_form (short) (no reviews: the firm has none, Q11) |
| About | banner · profile · text · split[R] · features (profile before the firm story: owner decision F6; no team section, Q8; the profile has no photo slot until REAL-01 arrives, Q7) |
| Services | banner · text[R] · cards · steps · text |
| Each service page | banner (with breadcrumbs and credentials) · quotes · checklist[R] · steps · pricing_note · "Other services" links · faq[R] (the pricing note is the firm's fee sentence, the same on all five pages, D17; it carries the Free Consultation button, owner decision F12) |
| Industries | banner · icon_grid · text (no highlights: Q24) |
| Contact | banner · contact_form (full, with contact details) · text ("Visiting our office", D37) · states[R] |
| Free Consultation | banner · text ("What to expect": D35, D32 and the booking line with `business.booking_phone`, D31) · contact_form (callback) (no booking section: the firm has no booking link yet, D31) |
| Career | banner · text |
| Privacy Policy | banner · prose[R] |
| Disclaimer | banner · prose[R] |
| Thank You | banner |
| 404 | banner |

Banner rules (owner decisions, 2026-12-08):

- A banner with a `button` also shows an Outline Call button (`ui.cta_call`, a `tel:` link). About, Services and Industries have the Free Consultation button in their JSON.
- The banner photo is for screens wider than 760px only: phones download nothing (a `<picture>` whose only source has `media="(min-width: 761px)"`, and a preload with the same media query).
- Service pages add, from `site.json` → `nav` only: breadcrumbs (Home › Services › the service) with `BreadcrumbList` JSON-LD, `business.credentials` as text under the banner buttons (no license line: owner decision F3), and an "Other services" row (`ui.other_services`) with the four other service pages, placed before the FAQ.
- Heading ids start with the page key (`page-services-tax-1-title`): Next.js keeps up to three earlier pages in the document, hidden, after a client-side navigation, so ids must not repeat between pages.

## Section types → components

One component per `type`, in `src/components/sections/`. A page renders its `sections` array in order through one `SectionRenderer`.

| `type` | Component | Fields in the JSON |
|---|---|---|
| `hero` | `Hero` | eyebrow, heading, text, buttons, trust, image |
| `banner` | `Banner` | eyebrow, heading, text, button, image |
| `stats` | `StatsBand` | items (value, label, optional) |
| `text` | `TextBlock` | eyebrow, heading, paragraphs, link, center |
| `split` | `Split` | eyebrow, heading, paragraphs, quote, image, flip |
| `cards` | `CardGrid` | eyebrow, heading, intro, items |
| `icon_grid` | `IconGrid` | eyebrow, heading, intro, link, grouped, only (industries come from `site.json`: an item is a name, shown with its group's icon, or `{ "name", "icon" }` for an industry with its own icon) |
| `steps` | `Steps` | heading, items |
| `features` | `Features` | heading, items, cols |
| `reviews` | `Reviews` | heading, items, link |
| `states` | `States` | heading, text (states from `business.states_served`) |
| `faq` | `Faq` | heading, items |
| `contact_form` | `ContactFormSection` | heading, text, variant, with_details, image |
| `profile` | `Profile` | heading, subtitle, paragraphs, facts, quote, image |
| `team` | `Team` | heading, items |
| `booking` | `Booking` | heading, text |
| `quotes` | `Quotes` | heading, items |
| `checklist` | `Checklist` | heading, items |
| `pricing_note` | `PricingNote` | heading, text |
| `prose` | `Prose` | blocks (pairs such as `["h2", "..."]`, `["p", "..."]`) |
| `highlights` | `Highlights` | heading, items |

## Forms

Three variants of one lead form. Every variant also has: hidden `form` name, the time the form was open (measured in the browser and sent with it, for the 3-second check), the honeypot field `website`, a Turnstile widget, and this line above the button: "By sending this form you agree that we may contact you about your request. Please do not include Social Security numbers or tax documents."

| | Contact (`variant: "full"`) | Home (`variant: "short"`) | Call-back (`variant: "callback"`) |
|---|---|---|---|
| Page | `/contact` | `/` | `/free-consultation` |
| Stored as `leads.form` | `contact` | `home` | `callback` |
| Fields | First name\*, Last name\*, Company name, Email\*, Phone\*, Preferred contact\*, Service needed\*, Industry, Message, How did you hear about us?, "Send me tax deadline reminders and tips" (checkbox) | Name\*, Email\*, Phone\*, Service needed\*, Preferred contact\*, Message | Name\*, Phone\*, Service needed\*, Best time to call (select) |
| Button | Send Message | Send Message | Request a Call |

Options:

- **Preferred contact:** Phone, Email, Zoom.
- **Service needed:** Accounting & Bookkeeping, Tax Services, Payroll Services, IRS Problem, Business Formation & Consulting, Other.
- **Industry:** Individual / Family, then every industry in `site.json` → `industries` in A–Z order, then Other.
- **How did you hear about us?:** Google, Friend / Referral, Facebook, Community, Other.
- **Best time to call:** Any time (the default), Morning, Afternoon (`forms.labels.best_time_options`). Not required.

Under the consent line of every variant: a link to `/privacy` with the footer's label "Privacy Policy".

**Contact details** (`with_details`, `/contact`): beside the full form, from `site.json` → `business`: address, phone (`tel:`), fax, email (`mailto:`), hours, and "Get directions" (`business.map_link`, new tab). Under them, optionally, the map: a closed `<details>` with the summary `ui.map_show` holding a Google Maps iframe (`links.map_embed_url`, `loading="lazy"`, title `ui.map_frame_title`, fixed height). Nothing is fetched from the map host until the visitor opens it (e2e: `tests/e2e/contact.spec.ts`). While `map_embed_url` is a TODO the map is left out in both modes and does not block launch.

After a successful submit the visitor goes to `/thank-you`. Server steps and limits: `04-ARCHITECTURE.md` and `06-SECURITY.md`.

States of every variant (Phase 4): a field error shows under its field (red border, icon, text from `forms.labels.errors`) and focus moves to the first wrong field; a line above the button says "Please check the fields marked in red." (`error_summary`), announced to screen readers; while sending, the button shows a spinner and `sending`; if the spam check fails, `verify_failed`; if the email and the database both fail, `send_failed` with the Call link (`ui.cta_call`). On the Contact page the details come before the form in the document (phones see address, hours and directions first); wide screens show them in the right-hand column.

**Booking section** (`/free-consultation`): embeds `links.booking_url` in an iframe (`loading="lazy"`, fixed height, title `ui.booking_frame_title`) with an "Open booking page" button (`ui.booking_open`, new tab), and below it "Prefer to talk now?" (`ui.booking_talk_now`) with a Call button. While `booking_url` is a TODO, the preview shows the yellow marker in its place and a production build is refused. Since 2026-12-13 `booking_url` is `"NONE"` (Q26) and no page has the section: a page with a booking section while the link is `NONE` fails the content check.

## Search

The header search icon opens a search box. It searches a small static index built from each page's `title` and `description` (pages marked `noindex` are left out). No external search service.

## SEO

- `title` and `description` of each page come from its JSON (`{{TODO}}` text stripped). Open Graph and the Twitter card (`summary_large_image`) use the same values and `src/app/opengraph-image.png`; each page has its canonical address at `site.domain`, and `<html lang>` is `site.language`. `tests/e2e/seo.spec.ts` checks all of it on every public route, and that no two pages share a title or a description.
- `AccountingService` schema (JSON-LD) on every content page (rendered by `PageSections`, `src/lib/site/json-ld.ts`): name, url, telephone, fax, email, address, opening hours (as `openingHoursSpecification`, the form Google documents; from `business.hours_schema`), and `sameAs` from the social links shown in the footer of every page and the desktop top bar: `facebook`, then `links.google_profile` as "Google reviews" (D30, 2026-12-15), `instagram`, `linkedin` (TODO and `NONE` left out). `sameAs` is built from those links only, so each of its URLs is a visible link. Area served (`states_served`) is added only on Home and Contact, and founder (Shafiq Hasan, President, CPA) only on Home and About, the pages that show them (Phase 7, 2026-12-10). Reason: Google's structured-data rules say "Don't mark up content that is not visible to readers of the page"; until Phase 7 the full block sat in the root layout, so every page described states and an owner it did not show. `tests/e2e/seo.spec.ts` checks every value against the page's visible text and links, at both widths in both browsers, and that no block holds a TODO.
- `BreadcrumbList` JSON-LD on the five service pages, matching the visible breadcrumb trail.
- `sitemap.xml` (`src/app/sitemap.ts`) lists every page that is not `noindex` (not Thank You, not the 404 page) at `site.domain`, in production mode; in preview it is empty. `robots.txt` (`src/app/robots.ts`): production allows indexing except `/admin` and names the sitemap; preview disallows everything (see `03-CONTENT.md`). Both are static.
- A page marked `noindex` in its JSON (Thank You) gets `noindex` in every mode; the 404 page too.

## Old-site redirects

Every address of the old site (`*.php`) redirects with a 301 to the closest new page. The rules are in `next.config.ts` (source: `docs/setup/next.config.ts.txt`) and were checked against all 85 old pages. The original Apache version is `docs/handoff/old-site-redirects.htaccess`.

`tests/e2e/redirects.spec.ts` (Phase 7) checks every old address named in `docs/old-site/` and every rule of `next.config.ts` against the Apache file's targets: a 301 to the right page, which answers 200. Behaviour it pins down:

- **Letter case:** an old address matches in any case (`/About.php`, `/ABOUT.PHP`): Next.js compiles the rules case-insensitive. New addresses are lower case only; `/About` is a 404, never a second copy of the page.
- **Trailing slash:** `/about.php/` takes two permanent hops: 308 to `/about.php` (Next.js drops the slash first), then 301 to `/about`. New pages: `/about/` → 308 → `/about`.
- **Query string:** kept (`/about.php?utm_source=x` → `/about?utm_source=x`).
- **The Apache file missed two old pages,** `footerpages.php` and `securitymeasures.php`; `next.config.ts` sends them home like the other utility pages.
- **`feedbackmail.php`** was only the old contact form's POST target, never a page: it stays a 404.

**The old domain (owner, 2026-12-16).** The site lives at https://www.shcpausa.com. On the hosts `shafiqhasancpa.com` and `www.shafiqhasancpa.com` (a Host rule, anchored, in `next.config.ts`), every old `.php` address goes with **one** 301 straight to its new page on https://www.shcpausa.com, and every other address, path and query kept, with one 301 to the same address there: no page, form or admin is served on the old domain. The rules do nothing until the old domain is added to the Vercel project on launch day (`runbooks/launch.md` E2, without Vercel's own redirect setting, which would add a hop), and never match `dev.shafiqhasancpa.com`. Next.js never redirects `/_next/` (hashed build files). `http://` and a trailing slash each add one hop first. Tests: `tests/unit/site/old-domain.test.ts` (Next.js's own config helper) and the "old domain" block of `tests/e2e/redirects.spec.ts` (the running server, with the old Host header).
