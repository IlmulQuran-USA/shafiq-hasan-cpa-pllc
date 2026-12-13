# 10 · Open items

Information and decisions still missing on 2026-12-07. The site can be built without them, but it cannot go live. When an item is answered, put the value in `content/`, record the source in `01-PROJECT.md`, and remove the item here.

The firm's own full checklist (51 items when the package was made) is `docs/handoff/03-Information-Checklist.md` and `Information_Checklist.xlsx`. Its questions about email, suite number, office hours, domain, WhatsApp, fax, Facebook, LinkedIn, Instagram, client portal link, Google rating and the four industries are answered (see `01-PROJECT.md`).

## Coming from files the owner will send

- CPA license line with the license number → `business.license_line`
- Years of experience → `business.years_experience`
- Languages spoken → `business.languages`
- Career: current openings, or "No openings right now." → `pages/career.json`

## Waiting on a link or account

- Calendly booking link (not set up yet), and the days and times for consultations → `links.booking_url`
- Google Business Profile share link → `links.google_profile` (used for "See all reviews on Google" and the schema)
- Google Maps embed link for the Contact page map (Google Maps › Share › Embed a map › the `src` address) → `links.map_embed_url`. Optional: until it is filled the map is simply left out, and the site can launch without it (owner decision, 2026-12-08)
- When the booking link exists: its domain goes into the Content Security Policy as a frame host (`06-SECURITY.md`), together with `https://www.google.com` for the map

## Shafiq Hasan and the team

- Short bio (3–4 sentences) and the year licensed → `pages/about.json`
- **Real photo of Shafiq Hasan** → `public/images/photos/shafiq-hasan-cpa.jpg`. Required: production will not build without it
- **Real photo of Shafiq Hasan with a client** (Home page, "Counting is our passion") → `public/images/photos/shafiq-hasan-client-meeting.jpg` (REAL-02). The alt text names him, so only a real photo can fill it (no stock or AI image of him, CLAUDE.md §4). Until then a neutral illustration shows
- **Real photo of the office** (About page, "Who we are") → `public/images/photos/accounting-team-working-environment.jpg` (REAL-03, owner decision 2026-12-08). **Please do not use AI-11 here**, although `docs/handoff/05-Images-and-Licensing.md` still lists "AI-11 or real photo": beside "Who we are", people in an AI image would be taken for the firm's staff. When the photo arrives, its alt text in `pages/about.json` is updated to describe it. Until then a neutral illustration shows
- White (reversed) version of the logo, and vector (SVG) files of both versions. The colour PNG is in place.
- Official AICPA and Intuit ProAdvisor badge files, if the firm wants logos instead of text
- Team members: name, role, one line, photo (the Team section stays hidden until given)
- Number of clients served (the number stays hidden until given)

## Services, prices, content

- Pricing text for each of the 5 services ("Starts at $__" or "Fixed fee after a free review")
- Consultation length and format
- Pricing promise and how fees are set (Home page)
- Accounting software supported; payroll software used; whether 1099 contractor payments are handled; the answer about tax extensions
- Typical meeting frequency for consulting clients
- 3 real client reviews with the clients' permission (the Reviews section stays hidden until given). If the firm wants them, reviews on the service pages too (the wireframe shows them; standards check, 2026-12-08)
- An FAQ for the Services overview page: 3–5 questions and answers, reviewed by the CPA. The wireframe has one; the content does not (standards check, 2026-12-08)
- Industries: short examples for the main industries, and whether the firm wants a page per industry later (standards check, 2026-12-08)
- Services overview intro (`pages/services.json`, "What we do"): the heading says accounting and tax, but the paragraph only talks about tax. The firm may want to reword it when it reviews the section (standards check, 2026-12-08)
- The 3 industries to highlight, with 2–3 sentences each (the Highlights section stays hidden until given)

## Pages built in Phase 3c: what a leading CPA firm site has that we cannot fill yet

Standards check of 2026-12-08 (Contact, Free Consultation, Career, Privacy Policy, Disclaimer, Thank You, 404). Nothing here was invented. The owner decided the open points on 2026-12-09 (marked **Decided**); the rest waits for the firm's information.

- **Contact:** how quickly the firm replies to a message or call (for example "We reply within one business day"), shown near the form.
- **Contact:** visiting details: parking, building entrance, suite access. The wireframe has a "Visit us" block (address, hours, parking, Google Map); address, hours, directions and the optional map are built, parking is not.
- **Decided (2026-12-09), Contact and Free Consultation:** no Zoom wording is added. Zoom stays a "Preferred contact" option in the forms only.
- **Free Consultation:** what happens in the consultation and what to bring or prepare (in addition to its length and format, already open above).
- **Free Consultation:** the consultation days and times (already open with the booking link).
- **Thank You:** what happens next (who replies, how soon) and a link to the client portal for existing clients.
- **Decided and built (2026-12-09), 404:** text links to Services and Contact under the button, with the menu's own labels. No search box on the page: the header has one.
- **Career:** how the firm hires (an equal-opportunity line, if the firm uses one). Waiting for the firm. **Decided (2026-12-09):** the page keeps the email-your-resume line; no career form.
- **Decided (2026-12-09), Privacy Policy and Disclaimer:** no accessibility statement and no Terms of Use page are built, because legal text must come from the firm. If the firm supplies either text later, it becomes a new page.

## Phase 3 critique of 2026-12-09: findings not built

The design critique of Contact, Free Consultation, Career, Privacy Policy, Disclaimer, Thank You and 404 (PR "Phase 3 follow-ups"). Built in that PR: the credentials on the Free Consultation banner (F1), tap links for the firm's email and phone inside text (F5), body text starting at the banner's left edge (F10), a thin rule above each legal heading (F11). The rest needs new wording, the owner's decision or the firm's information:

- **Needs new wording (for the firm):**
  - **F4, Contact form:** Industry and "How did you hear about us?" open on a blank first option; "Service needed" has "Select a service". A placeholder for each would need two new strings.
  - **F15, all forms:** nothing explains the red `*`. A short key such as "* required" above the fields would be a new string.
  - **F16, phone bottom bar:** its landmark is named "Contact", like the footer heading and the Contact page. A distinct name (for example "Quick contact") would be a new string.
  - **F13, Thank You:** one sentence and a Home button. Already open above ("what happens next"); also, after a call-back request the page says "We received your message".
- **Owner's decision:**
  - **F6, Contact:** a "Client Login" link (existing label, `links.client_portal`) under the form intro, for existing clients.
  - **F14, Career:** the closing band says "Book your free consultation", which is aimed at clients, not job seekers. `"no_cta": true` would remove it.
  - **F9, Contact "Areas we serve":** the state names are bordered tiles, which look clickable. A plain list would read as information.
  - **F8, Free Consultation:** on its own page, the header and bottom-bar Free Consultation buttons reload the page.
- **Later:**
  - **F7, Free Consultation:** once `links.booking_url` exists, check on a phone that the 640px booking frame does not push the "Open booking page" button out of reach.
  - **F12, Privacy Policy:** the three information sources of the Gramm-Leach-Bliley notice are three paragraphs ending in ";". A list needs a list block in the content (when the firm reviews the legal text).
- **Moved to Phase 4 (forms):** F2 (on phones, the address, hours and directions come after the whole Contact form) and F3 (the optional questions sit among the required ones; the field order itself is fixed by `02-SITE-STRUCTURE.md`).

## Wording comments from the Phase 3b design review (for the firm; nothing changed)

The owner decided not to change any wording for findings F16 to F26 (2026-12-08). These comments are for the firm when it reviews the text:

- **F17, service pages:** the breadcrumb, the eyebrow "SERVICES" and the heading say the same thing three times at the top. The firm may prefer no eyebrow on the service pages.
- **F18, eyebrows:** the small label above a heading is used on some sections and not others (below the banners, About has one only on "Who we are", "Company overview"; Services only on its intro, "What we do"). The firm may want one rule, for example an eyebrow on the banner and on the photo sections only.
- **F20, process wording:** the Services page says "Free consultation", "We do the work", "Review and file" (4 steps); the Tax page says "Free review", "Prepare and file" (3 steps); the phone bar says "Free Consult". "Free review" and "Free consultation" may read as two different offers. One set of words, matching the "Free Consultation" button, would be clearer.
- **F21, Services intro ("What we do"):** it covers tax only, while the page covers five services, and "minimize your tax burden" reads as an outcome promise (already open above; awaiting review).
- **F22, firm name:** written three ways: "SHAFIQ HASAN CPA PLLC" (About heading and text, Services text), "Shafiq Hasan CPA PLLC" (footer, page titles) and "P.L.L.C." in the logo. The all-capitals heading "About SHAFIQ HASAN CPA PLLC" reads as shouting. Related to the open question on the name above.
- **F23, Services closing section ("Staying current for you"):** two general sentences in a full section just before the closing band. The firm may merge them into the intro, or replace them once it approves a trust line.
- **F24, Industries group "Other":** one industry only (Pet Care & Animal Hospital). The firm may move it into an existing group or rename the group.
- **F26, photo descriptions:** the service banner photos are described only by the service name ("Tax Services") and the industry photos as "Industry photo". When the photos arrive, each needs a short description of what it shows.

Design findings of the same review (not wording, so not for the firm), decided by the owner on 2026-12-09:

- **F16, a single team card centred alone:** no change; waiting for the firm's team details.
- **F19, pricing box colour on a light section:** built. On a light section the pricing box keeps white with the 4px tertiary line and adds the card edge and shadow (DESIGN.md §7).
- **F25, credentials under the Services overview banner:** built, the same way as on the service pages.

## To confirm with the firm

- **Industry count.** `site.json` lists 39 industries, while the text says "40 industries" in four places (`pages/index.json` three times, `pages/industries.json` once). Either one industry is missing from the list or the number should be 39. Do not change either until the firm answers.
- The firm's Google profile shows the name as "Shafiq Hasan, CPA P.L.L.C."; the legal name is "SHAFIQ HASAN CPA PLLC". Which form should the site and schema use? (Currently `business.name` = "Shafiq Hasan CPA PLLC".)
- The old site's Employment page asks for a licensed CPA with at least four years of experience. Is that opening still current?
- **Tax resources.** Leading CPA firm sites usually offer a small resources area (tax deadline calendar, links to IRS and Texas forms, short guides). Does the firm want one? If yes: which items, and who keeps them current. Not built and not invented until the firm answers (standards check, Home page, 2026-12-08)

## Approval and legal

- Who approves the 21 review sections (name, role), and their written approval for each
- Review of the Privacy Policy and the Disclaimer, by an attorney if the firm wants
- The date the Privacy Policy is approved, and the list of services it must name
- Any extra disclaimer wording required by the Texas State Board of Public Accountancy
- The lead forms (Phase 4) use Cloudflare Turnstile (spam check: Cloudflare sees the visitor's IP address and browser details when the form is used), Resend (sends the request to the firm by email) and Supabase (stores it). The Privacy Policy should name them; the wording comes from the firm
- The new form messages in `content/site.json` (`forms.labels.errors`, `error_summary`, `sending`, `verify_failed`, `send_failed`, and `forms.email`) were written for Phase 4 and wait for the firm's review

## For Phase 5 (admin): found in the Phase 4 security review (done in Phase 5)

- Done: column-level update (`status`, `staff_note`) through `lead_admin`; the audit log written inside the functions and by a trigger, never by the staff session; CSV formula cells neutralised; default privileges revoked (`20261209084355_admin_access.sql`, `05-DATABASE.md`)

## Phase 5 (admin): open

- **The firm reviews the admin's text:** every screen text is in `content/admin.json` (written for Phase 5, outside the public content gate), plus the invite and reset email templates in `08-SETUP.md`
- **Who logs in to the admin** (names and emails), and who may invite staff and reset a lost phone (`docs/runbooks/lost-phone.md`)
- **Supabase Pro on launch day:** "Time-box user sessions" 8 hours and inactivity timeout 1 hour (`08-SETUP.md`)

## Phase 6 (security): closed 2026-12-10

- Done: the admin rate limit is now one firewall rule on every POST (Hobby) and two rules on Pro at launch (owner decision D3; the owner adds them, `09-LAUNCH-CHECKLIST.md`); the public forms refuse `? & = % #` in an email address (D5); the public CSP leaves out `/admin`
- Decided not to build (D6): a per-account count of wrong 6-digit codes. The remaining risk and its controls are in `06-SECURITY.md` → "Admin"

## Phase 6 (security): open

- **Cross-Origin-Opener-Policy:** approved (D10) but left out, because the WebKit test browser does not load a cross-site link into a page that sends it (`06-SECURITY.md` → "Headers"). The owner decides whether to look again, for example with a manual check in real Safari
- **HSTS `includeSubDomains`:** at the DNS step, once the firm's subdomains are known (`09-LAUNCH-CHECKLIST.md`)
- **Secret scanning after the repo goes private:** GitHub Team plus Secret Protection, or the hooks and the CI scan only; decided at launch (`09-LAUNCH-CHECKLIST.md`)
- **The booking link:** when the firm sends `links.booking_url`, its origin is added to the CSP's `frame-src` by the build, and the CSP e2e spec fails on any page that the booking frame breaks

## Phase 7: owner decisions (decided and built 2026-12-10)

- **About on phones, with the photo of Shafiq Hasan, was over the speed budget** (LCP 3.0–3.2 s, Performance 93–94: as a full-width picture the portrait was the largest paint, and Lighthouse's simulation then counts all the JavaScript). Decided: on phones the photo is a 104px square beside the heading (option 2); tablets and desktops unchanged. Result and each run's LCP: the Phase 7 pull request; layout: DESIGN.md §7 "Profile"; framing for the firm: `docs/handoff/07-Photo-Requirements.md`.
- **Rare false LCP failures in Lighthouse CI** (one run in three recorded the largest paint 1 µs after the first paint). Decided: every assertion uses the median of the 3 runs; each run is printed in the CI log; a unit test guards the limits (`00-PERFORMANCE.md` §5).

## Phase 7 (SEO, speed, accessibility): for the firm (nothing changed)

Found while testing every page on 2026-12-10. No wording was changed; these are for the firm when it reviews the text.

- **Page titles:** all different, as they should be. The Home title is 62 characters ("Dallas CPA for Individuals & Small Business | Shafiq Hasan CPA"); Google often cuts titles after about 60, so the end may show as "…". The firm may shorten it.
- **Page descriptions** (the text under the title in Google): all different. Google shows about 120 to 160 characters; with a short description it often picks a sentence from the page instead. Shorter than 100 characters today: Disclaimer 45, Career 51, IRS Representation 60, Contact 65, Free Consultation 69, Privacy Policy 72, Business Formation & Consulting 78, Payroll 80, Accounting & Bookkeeping 83, Tax Services 84, Services 99. The firm may lengthen them (the `description` line at the top of each file in `content/pages/`).
- **Photos:** what to send, in which shape and size: `docs/handoff/07-Photo-Requirements.md`. With them, the short photo descriptions of F26 above.
- **Structured data (information for Google) that could be added later.** Built now: the firm's name, address, phone, fax, email, hours, website and social and Google profile links, as the footer shows them; the states served on Home and Contact; Shafiq Hasan as founder on Home and About; the breadcrumb on the service pages (`02-SITE-STRUCTURE.md` → "SEO"). Not built, each needs something from the firm first:
  - *Service* on each service page: needs the firm's approved service descriptions (the review sections).
  - *Person* for Shafiq Hasan on About (name, job title, photo, credentials): needs the real photo and the approved profile text.
  - *Map position* (latitude and longitude): only with values the firm confirms; not guessed from the address.
  - *Logo:* needs the official logo file (REAL-05).
  - *Star rating and reviews:* Google ignores ratings a business shows about itself on its own site, so not planned; the Google profile carries them.
  - Not useful here: *FAQPage* (Google shows FAQ results only for government and health sites), *price range* (the firm publishes no prices).
- **Old address `feedbackmail.php`:** the old contact form sent its messages there; it was never a page, so it now answers "not found" and has no redirect. If the firm knows of anything that still sends to it, tell the developer.

## Admin v2: later, not now (owner, 2026-12-10)

Agreed to build after Admin v2 (`docs/admin-v2-plan.md`), not in it:

- An email to a person when a lead is assigned to them
- A daily or weekly summary email of the leads
- Note templates (ready-made texts for common notes)
- Automatic deletion of leads after the retention period (the period itself is still open, under "Decisions for this project": how many months a lead is kept)
- Letting staff export (in Admin v2 only the owner exports)

Added when Admin v2 closed (Stage 8, 2026-12-13):

- Move the daily job from Vercel Cron (`crons` in `vercel.json`) to Vercel Schedules, which Vercel says replaces Cron Jobs (existing `crons` keep working). Then the schedule can name its time zone (Central) and, on Pro, an exact time
- Firm holidays (`business.holidays`): stays empty until the firm sends its closed days (see "Decisions for this project")
- The Monday record email to a second address outside the firm (for example its IT contact), if the firm wants a copy kept by someone else
- A restore test: restore a Supabase backup to a copy once, and check "Check the record" and the fingerprints there (`docs/runbooks/restoring.md`)
- Supabase's `pg_cron`, if the site ever needs a database job that must run even when Vercel does not call; today nothing needs it

## Decisions for this project

- Accounts in the firm's name: GitHub organization, Vercel (Pro), Supabase, Resend, Cloudflare
- Access to the domain registrar / DNS, and which provider hosts the firm's email (for SPF, DKIM, DMARC)
- When the ProSites contract ends
- Who logs in to the admin (names and emails)
- The address of the Monday record email (`CHAIN_HEAD_EMAIL`, admin v2 Stage 8): ideally one the owner keeps outside this website's systems
- How many months a lead is kept
- Google Analytics: yes or no (if yes, the Privacy Policy changes)
- The visit counter (admin v2 Stage 6) is built and off. Before it is turned on (`analytics.visit_counter` in `content/site.json`: `"off"` or `"on"`, takes effect with the next deployment), the firm adds a paragraph to the Privacy Policy, in its own words, covering the facts in `docs/runbooks/visit-counter-on.md` (section 1; since Stage 8 the daily visitor codes are deleted by 9 am Central the next day). The setting has no help note in the file itself: `content/site.json` reaches every visitor's browser, so each word there costs every page
- Days the office is closed (admin v2 Stage 7, L9): `business.holidays` in `content/site.json`, a list of dates such as `"2026-12-25"`, empty today. The admin's "New for more than one business day", time to first contact and the next-business-day follow-up skip them. The firm keeps the list (each year's closed days); it takes effect with the next deployment
- Monthly newsletter: the current one is generic content from CPA Site Solutions and its sign-up runs on their service, so it ends when ProSites is cancelled. Keep one or not?
- Client portal: stays on the existing portal for now. Final decision at the end, when the firm's admin gives the details
