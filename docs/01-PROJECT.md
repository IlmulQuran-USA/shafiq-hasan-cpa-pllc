# 01 · Project

## What this is

A new website for **Shafiq Hasan CPA PLLC**, replacing the firm's ProSites site at https://www.shafiqhasancpa.com. The new site goes live at **https://www.shcpausa.com** (owner, 2026-12-16); the old domain then redirects to it.

- **Goal 1:** build trust in the firm.
- **Goal 2:** bring in Free Consultation requests (booking, call-back form, contact form, phone).
- **Standard:** an American CPA firm's site. Professional quality and security are the first requirements.
- **Rule for all data:** nothing is filled in by guessing. A fact is either confirmed (table below) or stays a `{{TODO}}` marker.

Developer: Muhammad Nurul Ahsan. Content approval: the firm only (see `03-CONTENT.md`).

## Scope

**In**

- 16 public pages: Home, About, Services, 5 service pages, Industries, Contact, Free Consultation, Career, Privacy Policy, Disclaimer, Thank You, 404.
- 3 forms (Contact, Home short form, Call-back): emailed to the firm and stored as leads.
- Staff admin at `/admin`: leads inbox only (list, status, notes, CSV export, audit log), login with MFA.
- Redirects from every old `.php` address, security headers, SEO basics.

**Out**

- No file upload and no field for SSN, date of birth, bank or tax details, anywhere.
- No client document storage and no own client portal. The site links to the firm's existing portal.
- No blog, newsletter, calculators or tax-library pages from the old site.
- No content editing from the admin. Text changes go through `content/` and Git.
- No WhatsApp.

## Confirmed facts

Every value below is already in `content/site.json`.

| Fact | Value | Source |
|---|---|---|
| Name (on the site, in the schema and the admin) | Shafiq Hasan CPA P.L.L.C. | The firm, 2026-12-14 (D1), confirmed by message 2026-12-15; before, "SHAFIQ HASAN CPA PLLC" (owner, 2026-12-07) |
| Address | 100 North Central Expressway, Suite 914, Richardson, TX 75080 | Owner, 2026-12-07 (Suite 914 is current; the old Suite 1020 is dropped) |
| Phone | 214-256-4111 (+12142564111) | Owner; old site |
| Booking phone (Free Consultation page only) | 945-230-8904 (+19452308904) | The firm, 2026-12-14 (D31) |
| Fax | 214-279-0011 | Old site; owner confirmed it stays |
| Email (shown, and receives form messages) | info@shcpausa.com | The firm, 2026-12-13 (Q1, Q48); before, info@shafiqhasancpa.com from the old site |
| Office hours | Mon–Fri 9:00 AM–5:00 PM, closed Sat and Sun | Firm's Google Business Profile, 2026-12-07 |
| Google rating | 4.2 from 14 reviews | Google Business Profile, 2026-12-07. A snapshot: re-check before launch |
| Domain | https://www.shcpausa.com | Owner, 2026-12-16; before, https://www.shafiqhasancpa.com (owner), which redirects to the new domain from launch day on and stays registered |
| Client portal | https://www.securefirmportal.com/Account/Login/18672 | Old site |
| Facebook | https://facebook.com/shafiqhasancpa | Owner |
| Google Business Profile | https://search.google.com/local/reviews?placeid=ChIJQXpVfnEfTIYRSLom3kt3QoI (shown as "Google reviews") | The firm, 2026-12-14 (D30) |
| Instagram | NONE | The firm, 2026-12-13 (Q47: Facebook only) |
| LinkedIn | NONE | Owner, 2026-12-07 |
| WhatsApp | NONE | Owner, 2026-12-07 |
| Credentials | Member of AICPA; Intuit Certified ProAdvisor (QuickBooks); Authorized IRS e-file Provider | Old site; owner confirmed the first two are genuine. The third: the firm, 2026-12-14 (D7: still current, may be shown) |
| States served | Texas, Florida, Arkansas, New York, Kansas, Alabama, California, Mississippi, Delaware | Handoff package (from the firm's demo file); confirmed by the firm 2026-12-13 |
| Years of experience | 23 (shown as "23+") | The firm, 2026-12-13 (Q2) |
| Clients served | 2000 (shown as "2000+") | The firm, 2026-12-13 (Q3); more than 2000, confirmed by message 2026-12-15 (D9) |
| Languages | English, Bengali | The firm, 2026-12-13 (Q9) |
| License line | NONE: not shown | The firm, 2026-12-13 (Q4: "No need to add"); 2026-12-14 (D2): "Licensed Texas CPA", no number, which the footer already says |
| Booking link | NONE: no booking section | The firm gave none, 2026-12-13 (Q26); none yet, one to be set up with info@shcpausa.com (D31, 2026-12-14) |
| Firm established | 2010 | The firm, 2026-12-14 (D6) |
| Launch date | January 1, 2027 | The firm, 2026-12-14 (D59) |
| Industries | Six groups, 41 industries, shown as "40+" | The firm, 2026-12-13 (Q23, Q37) |

Not used from the old site: the second phone 214-529-3544 and Suite 1020 (old address block), its tax-library text, its prices, guarantees and settlement claims.

## Owner decisions

| Date | Decision |
|---|---|
| 2026-12-07 | Stack: Next.js 16, Tailwind + shadcn/ui, Supabase, Resend, Cloudflare Turnstile, Vercel |
| 2026-12-07 | Database: Supabase (free plan to start, Pro at launch) |
| 2026-12-07 | Fonts: Lato + Source Sans 3 (from the firm's design brief), not the system font of the static handoff |
| 2026-12-07 | Client portal: keep linking to the existing portal. The site stores no client files. Revisit at the very end, when the firm's admin gives details |
| 2026-12-07 | Booking: Calendly, not set up yet. `links.booking_url` stays a TODO until the link exists |
| 2026-12-07 | Google Business Profile share link: not available yet. `links.google_profile` stays a TODO (filled 2026-12-15, see below) |
| 2026-12-07 | Fax number is shown in the footer and on the Contact page |
| 2026-12-07 | CPA license number, years of experience, languages and Career details will come from files the owner sends |
| 2026-12-07 | Lighthouse CI skips the `is-crawlable` audit: preview pages (and every Vercel preview) are `noindex` by design. SEO must still score 95+ on every other audit; crawlability is checked on the production domain at launch |
| 2026-12-07 | New logo and brand colours (blue + orange, see DESIGN.md) replace the red brand of the handoff package. Logo files are in public/images/brand/ |
| 2026-12-08 | Motion: the site should feel alive with smooth motion wherever it helps (DESIGN.md §9). CSS and React's built-in `<ViewTransition>` only, no animation library; the performance budget is unchanged |
| 2026-12-08 | 404 page: a root `not-found.tsx` with the full site header and footer (shared `SiteChrome`). Static, real 404 status |
| 2026-12-08 | Contact page map: optional. A closed `<details>` "Show map" under "Get directions" holds a lazy Google Maps iframe, so it costs nothing until a visitor opens it. Source `links.map_embed_url`; while it is a TODO the map is left out in both modes and does not block launch |
| 2026-12-08 | Call-back form "Best time to call": a select, not required, "Any time" (default), "Morning", "Afternoon" |
| 2026-12-08 | Every lead form has a link to the Privacy Policy under its consent line, with the footer's label "Privacy Policy" |
| 2026-12-08 | `sitemap.xml` and `robots.txt` built in Phase 3 (moved from Phase 7), with the preview and production behaviour of `03-CONTENT.md` |
| 2026-12-08 | Phase 3b design review, F1: in production a missing optional photo is left out and the section drops its image column; preview keeps the placeholder |
| 2026-12-08 | F3: no license line on the service banners (credentials only). F10: Industries order unchanged until the firm supplies the highlights |
| 2026-12-08 | F6: on About, the owner's profile comes right after the banner, before the firm story (sections reordered, no wording changed) |
| 2026-12-08 | F8, F9: phone density. About values: a compact list on phones (icon beside the title and line). Industries (grouped): the icon once beside each group heading and compact two-column rows of names on phones; tiles stay on wider screens |
| 2026-12-08 | F12: the pricing note on each service page carries a Free Consultation button (label and page of `nav_button`) |
| 2026-12-08 | F16–F26: no wording changed; the wording comments are listed for the firm in `10-OPEN-ITEMS.md` |
| 2026-12-09 | 404: text links to Services and Contact under the button (the menu's labels). No search box on the page; the header has one |
| 2026-12-09 | F25: the Services overview banner shows the credentials, as the service pages do. F19: on a light section the pricing box gets the card edge and shadow. F16: no change until the firm sends its team details |
| 2026-12-09 | No accessibility statement and no Terms of Use page: legal text must come from the firm. Career keeps the email-your-resume line, no form. No Zoom wording on Contact or Free Consultation |
| 2026-12-13 | The firm's answers to the review questions applied (PR "firm-answers"; every change with its question number in `handoff/03-Information-Checklist.md` and `handoff/04-Content-Review-Checklist.md`). Where the firm gave nothing, the item was removed, not guessed |
| 2026-12-13 | `CHAIN_HEAD_EMAIL` joins the launch guard: a production build refuses to run without it |
| 2026-12-15 | The firm's second answers applied (PR "firm-answers-2"; every change with its D number in `handoff/03-Information-Checklist.md` and `handoff/04-Content-Review-Checklist.md`). Where the firm gave nothing, nothing was added |
| 2026-12-15 | The Google profile link (D30) is shown as the text link "Google reviews" wherever the social links appear (footer, desktop top bar), after Facebook, so it can be in `sameAs` under the rule that every structured-data link is visible. The Privacy Policy's "Third-party services" paragraph (written by the developer, D40) is in place, and the Privacy Policy waits for the CPA's approval again |
| 2026-12-14 (firm) | The CPA reviews the Privacy Policy and the Disclaimer (D38). No extra disclaimer wording (D39). No Google Analytics (D41). No accessibility statement and no Terms of Use page (D42). The firm does not need to review the form messages (D47). No industry highlights (D25) |
| 2026-12-14 (firm) | A form request (lead) is kept for 1 year (D54). Automatic deletion is built off (after v2, P4, 2026-12-15): an owner turns it on in Settings ("Keep form requests", 12 months) after its migration is pushed |
| 2026-12-14 (firm) | The accounts move to info@shcpausa.com before launch (D57). The firm wants the site live on January 1, 2027 (D59) |
| 2026-12-14 (firm) | Wanted, not built: a small tax resources area that needs little upkeep (D27), a monthly newsletter (D28), a booking link set up with info@shcpausa.com (D31). Listed in `10-OPEN-ITEMS.md` |
| 2026-12-16 | The site goes live at https://www.shcpausa.com, not at shafiqhasancpa.com. Both forms of the old domain redirect permanently to the new one from launch day on (one hop for every old address, `next.config.ts`); dev.shafiqhasancpa.com stays the test address until launch |
| 2026-12-16 | Vercel stays on the Hobby plan at launch. Vercel's Fair Use Guidelines require Pro for commercial use; the owner knows it; the fallback is one month of Pro. The firewall keeps its one rule. Supabase Pro and paid secret scanning wait for the owner's decision |
| 2026-12-16 | The accounts are in the firm's name, opened with the firm's Gmail address (not info@shcpausa.com as D57 said): GitHub personal account shcpausa (the repository `shcpausa/shafiq-hasan-cpa-pllc`; not an organization, which Vercel Hobby cannot deploy privately; the organization Shafiq-Hasan-PLLC stays empty), Vercel team shcpausa-2077 (Hobby), Supabase "shcpausa's Org" (Free; project ref, address and keys unchanged), Resend team "Shafiq Hasan CPA" (sending domain and keys unchanged), two new Cloudflare Turnstile widgets (reported by the owner; live test to be confirmed) |
| 2026-12-16 | The firm's review of the whole site is complete (the owner's statement): every text stays as it is, and the five sections still waiting are approved (`"reviewed": true`, no wording changed). An "Admin Login" link (to `/admin`) is added to the desktop top bar after Client Login |
| 2026-12-17 | Header: 64px on phones (was 80px), 80px from the tablet breakpoint; the space above and below its contents is equal (the 1px border sits under the inner height); the header logo is drawn from the firm's file with its 6px empty margin trimmed (`…-logo-v2.png`, 1009×256), so it is exactly as tall as the Free Consultation button (48px). The admin logo keeps the original file (DESIGN.md §2, §5) |
| 2026-12-17 | Font: Plus Jakarta Sans everywhere, replacing Lato + Source Sans 3 (the owner's decision) |
| 2026-12-19 | The visit counter stays **on** (`content/site.json` `analytics.visit_counter` `"on"`, live since 2026-12-17) and must not be turned off by accident. Turning it off needs the owner's decision first; the unit test `tests/unit/visits/counter-stays-on.test.ts` fails while the file says anything else, and changes only in the same pull request as that decision. A test or CI job that needs it off for one case sets that in its own fixture or environment, never in the file. Two things outside the code can stop it: `VISIT_TOKEN` removed in Vercel (the next production build fails; the deployment already live keeps counting), and `VISIT_TOKEN` changed in Vercel without its SHA-256 in `private.visit_token` (visits are no longer recorded). The token and its SHA-256 are always changed together (`docs/runbooks/visit-counter-on.md`) |

## Changes made to the handoff content

The `content/` folder is the handoff package's content with these changes only:

- `site.json`: 13 of 19 missing values filled from the facts above; `fax` and `credentials` added.
- `pages/privacy.json`: the old site's Gramm-Leach-Bliley client-information notice added word for word, minus one sentence about the old vendor's data centers. Still flagged for review.
- `pages/disclaimer.json`: draft paragraphs replaced with the old site's own disclaimer text, minus the old vendor's phone line. Still flagged for review.
- `pages/contact.json`, `pages/index.json`, `pages/services.json`: WhatsApp wording removed.
- `site.json`: `ui` block added (2026-12-08, owner-approved wording): the labels of the shared layout — skip link, menu and search buttons, search messages, Client Login, mobile bar, CTA band call button, footer headings and contact labels, copyright line, the "opens in a new tab" note and the social network names.
- `pages/index.json`: the hero Call button style changed from `outline-light` to `outline` (2026-12-08, owner-approved). The hero has a light background (DESIGN.md §7), where white outline-light text would not show. Style only; no wording changed.
- `site.json`: `forms.labels` added (2026-12-08, owner-approved): the field labels, options, consent line and button texts of the three lead forms, word for word from `docs/02-SITE-STRUCTURE.md` "Forms", plus "Select a service" as the empty first option of the Service dropdown.
- `pages/about.json`, `pages/services.json`, `pages/industries.json`: a Free Consultation button added to each banner (`{"label": "Free Consultation", "page": "free-consultation"}`, the same label and page as the service banners) (2026-12-08, owner-approved), so every page has its main call to action on the first screen.
- `pages/about.json`: the eyebrow "Our mission" removed from the mission section, where it repeated the heading "Our mission" (2026-12-08, owner-approved). No wording changed.
- `pages/about.json`: the "Who we are" photo slot now asks for the firm's real office photo: `ref` AI-11 → REAL-03, alt "Accounting team working together" → "The office of Shafiq Hasan CPA PLLC in Richardson, Texas" (2026-12-08, owner-approved). Beside "Who we are", people in an AI image would be read as the firm's staff (CLAUDE.md §4). The alt text is updated when the real photo arrives, to describe what it shows.
- `site.json`: `ui.other_services` = "Other services" (2026-12-08, owner-approved wording), the heading of the links to the other services on each service page; and `ui.breadcrumb` = "Breadcrumb", the accessible name of the breadcrumb trail on the service pages (read by screen readers, not shown).
- `site.json` (2026-12-08, owner-approved wording): `ui.booking_open` "Open booking page", `ui.booking_talk_now` "Prefer to talk now?" (both from `02-SITE-STRUCTURE.md` "Booking section"), `ui.booking_frame_title` "Booking calendar" (the booking iframe's accessible name), `ui.map_show` "Show map", `ui.map_frame_title` "Map of our office"; `forms.labels.best_time_options` "Any time", "Morning", "Afternoon"; `links.map_embed_url` added as a TODO (optional).
- `pages/free-consultation.json`: the call-back form photo is the real photo of Shafiq Hasan, not the AI support-team image: file `photos/client-support-team.jpg` → `photos/shafiq-hasan-cpa.jpg`, alt "Friendly client support team" → "Shafiq Hasan, CPA, President", `ref` AI-10 → REAL-01, not required (2026-12-08, owner-approved). Beside "Prefer we call you?", people in an AI image would be read as the firm's staff (CLAUDE.md §4); the wireframe shows his photo there.
- `pages/about.json`: sections reordered to banner, profile, mission, "Who we are", values, team (2026-12-08, owner decision F6). No wording changed.

- The firm's answers of 2026-12-13 (all files; list with question numbers in `handoff/03-Information-Checklist.md`): the email address, years, clients, languages and industries filled in; the license line, booking link and Instagram set to `NONE`; the bio, "Licensed CPA since", the team, the reviews, the five pricing notes, the industry highlights, the booking section, the Free Consultation banner line, the extension question, the Privacy Policy's "Last updated" line and the Disclaimer's last paragraph removed; the Home "Why choose us" item 2, four FAQ answers and the Career line set from the firm's answers; 17 sections approved (`"reviewed": true`). The Home grid lists the same ten industries by their new names. The "Counting is our passion" and "Who we are" pictures are now generated pictures (AI-03, AI-11b).

- The firm's second answers of 2026-12-14 (list with D numbers in `handoff/03-Information-Checklist.md`): the name written "Shafiq Hasan CPA P.L.L.C." everywhere; "Authorized IRS e-file Provider" added to the credentials; the booking phone added; back on the site with the firm's text: the About profile sentence, the five pricing notes, the Free Consultation banner line, the extension question; new: the Free Consultation "What to expect" and the Contact "Visiting our office" sections; the Home fees answer, the Services intro, the Tax step "Free consultation", the Contact form text, the Thank You line and the Career lines set from the firm's answers. No section approved or un-approved.

- The owner's decisions of 2026-12-16: `site.domain` is `https://www.shcpausa.com`; the five sections still waiting are approved (`"reviewed": true` on Home "How it works" and "Frequently asked questions", About "Who we are", Services "One firm for your accounting and tax needs" and the Privacy Policy), no wording changed; `ui.admin_login` = "Admin Login" (the owner's wording), the label of the new top-bar link to the staff admin.

Everything else is unchanged from the package.
