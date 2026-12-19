# 10 · Open items

Information and decisions still missing on 2026-12-07. The site can be built without them, but it cannot go live. When an item is answered, put the value in `content/`, record the source in `01-PROJECT.md`, and remove the item here.

The firm's own full checklist (51 items when the package was made) is `docs/handoff/03-Information-Checklist.md` and `Information_Checklist.xlsx`. Its questions about email, suite number, office hours, domain, WhatsApp, fax, Facebook, LinkedIn, Instagram, client portal link, Google rating and the four industries are answered (see `01-PROJECT.md`).

**For the firm:** the questions below that the firm must answer are collected, in plain English and with where each answer goes, in `firm/open-questions.md` (2026-12-14). Keep both in step when an item closes.

**2026-12-13:** the firm answered the review questions (each answer with its question number: `handoff/03-Information-Checklist.md`). The items they close are removed below. Where the firm gave nothing (bio, year licensed, team, reviews, prices, consultation length, booking link, industry highlights, the extension answer), the item was removed from the site, not guessed; it comes back only if the firm sends it.

**2026-12-15:** the firm answered a second document (59 items, D1 to D59; each answer with its D number: `handoff/03-Information-Checklist.md`). The items it closes are removed below; the decisions are recorded in `01-PROJECT.md`.

**Launch on January 1, 2027 (D59):** the steps in order, with proposed latest dates: `runbooks/launch.md`. What the firm still has to send, most urgent first: `firm/before-launch.md`. The proposed dates need the firm's answers to the paid-plan and account questions by December 18, 2026.

## The owner's decisions of 2026-12-16

- **The firm's review is complete.** The owner states that the whole site has been reviewed and every text stays where it is and as it is. The five sections that still waited (Home "How it works" and "Frequently asked questions", About "Who we are", Services "One firm for your accounting and tax needs", the Privacy Policy with its "Third-party services" paragraph, D40) carry `"reviewed": true`; no wording changed. `CONTENT_MODE=production npm run content:check` reports 0 items that block launch for content. The questions only Shafiq Hasan can answer (the D-numbered items below) stay open: they are questions, not page sections
- **The new domain:** the site goes live at https://www.shcpausa.com (`site.domain`). shafiqhasancpa.com and www.shafiqhasancpa.com redirect every address to it from launch day on (`next.config.ts`, one hop; `runbooks/launch.md`). dev.shafiqhasancpa.com stays the test address until launch
- **Vercel stays on the Hobby plan at launch.** Vercel's Fair Use Guidelines require Pro for commercial use; the owner knows it, and the fallback is one month of Pro. The firewall keeps its one rule, "POST limit per IP"; the rules written for Pro (`06-SECURITY.md`) apply only if the project moves to Pro. A consequence to watch: without the Pro rule "Admin work POSTs" (`admin-v2-plan.md`, N-D11), every admin click counts against that one rule, 20 POSTs a minute per IP shared by everyone behind the office's address; if staff are refused (429) in normal work, read the rule's log before raising anything
- **Waiting for the owner's decision:** Supabase Pro (backups, the session time-box and inactivity timeout, leaked-password protection; the project is on the Free plan) and paid secret scanning once the repository is private. Their steps stay in `runbooks/launch.md` and `09-LAUNCH-CHECKLIST.md`, marked so
- **Accounts in the firm's name (done 2026-12-16):** GitHub (the personal account shcpausa, not an organization: Vercel's Hobby plan does not deploy a private repository owned by an organization; the organization Shafiq-Hasan-PLLC exists and stays empty), Vercel (team shcpausa-2077, Hobby), Supabase ("shcpausa's Org", Free), Resend (team "Shafiq Hasan CPA"), Cloudflare Turnstile (two new widgets). Opened with the firm's Gmail address, not info@shcpausa.com as D57 said. Details: `runbooks/launch.md` B1
- **Open: the live test of the new Turnstile widgets** (one form and one staff sign-in on dev.shafiqhasancpa.com), reported set up by the owner but not yet confirmed
- **Open: the daily job after the move.** Vercel lists cron jobs under Schedules now and calls Cron Jobs a legacy feature; after the transfer the list was empty. The next production deployment registers `vercel.json`'s job again; check that `/cron/daily` is listed (`runbooks/launch.md` B2)
- **Open: the sending domain.** Resend still sends from `notify.shafiqhasancpa.com` (unchanged on purpose). Moving it to the new domain (new DNS records in shcpausa.com, `LEADS_FROM_EMAIL` and the Supabase SMTP sender changed) is not planned for launch
- **Removed:** the folder `web-tmp` (16 files left over from the first scaffold; Vercel's import screen read it as a second app). `08-SETUP.md` keeps the record of how the scaffold was made

## The visit counter, committed "on" (2026-12-19)

- **No CI job builds the site with the counter off.** `content/site.json` has `analytics.visit_counter` `"on"` (live since 2026-12-17), and it stays on by the owner's decision of 2026-12-19 (`01-PROJECT.md`; the unit test `tests/unit/visits/counter-stays-on.test.ts`). Every job builds the committed content, so the browser test "while the counter is off" (`tests/e2e/visits.spec.ts`) is skipped everywhere. Left so by the owner's decision of 2026-12-19; to be revisited only if the counter is ever to be turned off (then a job builds an "off" copy in its own checkout or environment, never by changing the file)

## Found while writing the launch runbook (2026-12-15)

- **The visit counter's firewall limit on Pro** is given twice in `admin-v2-plan.md`: 30 a minute (N-D11) and 60 a minute with a 1-minute deny (G5). It matters only if the project moves to Pro (it stays on Hobby at launch, 2026-12-16) and the visit counter is on
- **Supabase Site URL:** `https://www.shcpausa.com` since the decision of 2026-12-16 (`site.domain`; before, `www.shafiqhasancpa.com`, and before 2026-12-15 the bare domain). Set before launch day, once the new domain answers (`runbooks/launch.md` B6)
- **What dev.shafiqhasancpa.com shows after launch** is not decided (proposed in the runbook: a redirect to `www.shcpausa.com`)

## Waiting for Shafiq Hasan himself

- The items of the second document whose answer was only his name: D3, D8, D11 to D15, the answers to D26, D33, D43, D44, D49, D52, D53, D55 and D58
- D56, which company hosts the firm's email (for SPF, DKIM, DMARC): the answer was an email address, not the host

## Wanted by the firm, not built (2026-12-14)

- **A booking link (D31).** The firm has none and wants one set up with info@shcpausa.com. Until then the Free Consultation page says to call 945-230-8904 (`business.booking_phone`) or email; with a link, `links.booking_url` gets it and the booking section comes back (its CSP note: "Phase 6 (security): open")
- **A small tax resources area (D27)** that needs little upkeep. Which items it holds is still open (`firm/open-questions.md`); nothing is invented
- **A monthly newsletter (D28).** The current one is generic content from CPA Site Solutions and its sign-up runs on their service, so it ends when ProSites is cancelled. How it continues is still open

## Waiting on a link or account

- **Closed 2026-12-15, Google Business Profile link (D30):** `links.google_profile`, shown as "Google reviews" after Facebook in the footer and the desktop top bar, and in `sameAs` (owner decision)
- Google Maps embed link for the Contact page map (Google Maps › Share › Embed a map › the `src` address) → `links.map_embed_url`. Optional: until it is filled the map is simply left out, and the site can launch without it (owner decision, 2026-12-08)

## Shafiq Hasan and the team

- **Real photo of Shafiq Hasan** → `public/images/photos/shafiq-hasan-cpa.jpg`. Not sent (Q7) and no longer required: About shows the profile without a photo slot; when the file is added it shows with no code change
- **Generated pictures: which tool made them** (owner). The nine generated pictures are in place (2026-12-13, record in `handoff/05-Images-and-Licensing.md`); the name of the AI tool and account that made them, and that its terms allow commercial use, are not recorded yet
- Vector (SVG) files of both versions of the logo. The colour PNG and the white PNG are in place (the white one, sent by the owner on 2026-12-14, is `public/images/brand/shafiq-hasan-cpa-logo-white-v2.png`).
- Official AICPA and Intuit ProAdvisor badge files, if the firm wants logos instead of text

## Services, prices, content

- An FAQ for the Services overview page: 3–5 questions and answers, reviewed by the CPA. The wireframe has one; the content does not (standards check, 2026-12-08)
- Industries: whether the firm wants a page per industry later (standards check, 2026-12-08; the firm skipped the industry descriptions, Q24)
- Services overview intro (`pages/services.json`, "What we do"): reworded to cover all five services, as the firm asked (D46, 2026-12-15); the new wording waits for the firm's approval

## Pages built in Phase 3c: what a leading CPA firm site has that we cannot fill yet

Standards check of 2026-12-08 (Contact, Free Consultation, Career, Privacy Policy, Disclaimer, Thank You, 404). Nothing here was invented. The owner decided the open points on 2026-12-09 (marked **Decided**); the rest waits for the firm's information.

- **Closed 2026-12-15, Contact:** the reply time (D36) is in the form's text; "Visiting our office" (D37) follows the form.
- **Decided (2026-12-09), Contact and Free Consultation:** no Zoom wording is added. Zoom stays a "Preferred contact" option in the forms only.
- **Closed 2026-12-15, Free Consultation:** the length and format (D34) in the banner; "What to expect" (D35, D32) with the booking number (D31).
- **Thank You:** a link to the client portal for existing clients. (Who replies and how soon: "within one business day", D36.)
- **Decided and built (2026-12-09), 404:** text links to Services and Contact under the button, with the menu's own labels. No search box on the page: the header has one.
- **Closed 2026-12-15, Career:** the equal-opportunity line (D50) and "Please check back for future career opportunities." (D48). **Decided (2026-12-09):** the page keeps the email-your-resume line; no career form.
- **Decided (2026-12-09), Privacy Policy and Disclaimer:** no accessibility statement and no Terms of Use page are built, because legal text must come from the firm. The firm wants neither (D42, 2026-12-14).

## Phase 3 critique of 2026-12-09: findings not built

The design critique of Contact, Free Consultation, Career, Privacy Policy, Disclaimer, Thank You and 404 (PR "Phase 3 follow-ups"). Built in that PR: the credentials on the Free Consultation banner (F1), tap links for the firm's email and phone inside text (F5), body text starting at the banner's left edge (F10), a thin rule above each legal heading (F11). The rest needs new wording, the owner's decision or the firm's information:

- **Needs new wording (for the firm):**
  - **F4, Contact form:** Industry and "How did you hear about us?" open on a blank first option; "Service needed" has "Select a service". A placeholder for each would need two new strings.
  - **F15, all forms:** nothing explains the red `*`. A short key such as "* required" above the fields would be a new string.
  - **F16, phone bottom bar:** its landmark is named "Contact", like the footer heading and the Contact page. A distinct name (for example "Quick contact") would be a new string.
  - **F13, Thank You:** one sentence and a Home button. The reply time is in it since D36; after a call-back request the page still says "We received your message".
- **Owner's decision:**
  - **F6, Contact:** a "Client Login" link (existing label, `links.client_portal`) under the form intro, for existing clients.
  - **F14, Career:** the closing band says "Book your free consultation", which is aimed at clients, not job seekers. `"no_cta": true` would remove it.
  - **F9, Contact "Areas we serve":** the state names are bordered tiles, which look clickable. A plain list would read as information.
  - **F8, Free Consultation:** on its own page, the header and bottom-bar Free Consultation buttons reload the page.
- **Later:**
  - **F7, Free Consultation:** if the firm adds a booking link later, check on a phone that the 640px booking frame does not push the "Open booking page" button out of reach.
  - **F12, Privacy Policy:** the three information sources of the Gramm-Leach-Bliley notice are three paragraphs ending in ";". A list needs a list block in the content (when the firm reviews the legal text).
- **Moved to Phase 4 (forms):** F2 (on phones, the address, hours and directions come after the whole Contact form) and F3 (the optional questions sit among the required ones; the field order itself is fixed by `02-SITE-STRUCTURE.md`).

## Wording comments from the Phase 3b design review (for the firm; nothing changed)

The owner decided not to change any wording for findings F16 to F26 (2026-12-08). These comments are for the firm when it reviews the text:

- **F17, service pages:** the breadcrumb, the eyebrow "SERVICES" and the heading say the same thing three times at the top. The firm may prefer no eyebrow on the service pages.
- **F18, eyebrows:** the small label above a heading is used on some sections and not others (below the banners, About has one only on "Who we are", "Company overview"; Services only on its intro, "What we do"). The firm may want one rule, for example an eyebrow on the banner and on the photo sections only.
- **F20, process wording** (the Tax page says "Free consultation" since D45, 2026-12-15; the rest stands): the Services page says "Free consultation", "We do the work", "Review and file" (4 steps); the Tax page says "Free review", "Prepare and file" (3 steps); the phone bar says "Free Consult". "Free review" and "Free consultation" may read as two different offers. One set of words, matching the "Free Consultation" button, would be clearer.
- **F21, Services intro ("What we do"):** it covers tax only, while the page covers five services, and "minimize your tax burden" reads as an outcome promise (already open above; awaiting review).
- **F22, firm name:** closed 2026-12-15: "Shafiq Hasan CPA P.L.L.C." everywhere (D1). It was written three ways: "SHAFIQ HASAN CPA PLLC" (About heading and text, Services text), "Shafiq Hasan CPA PLLC" (footer, page titles) and "P.L.L.C." in the logo. The all-capitals heading "About SHAFIQ HASAN CPA PLLC" reads as shouting. Related to the open question on the name above.
- **F23, Services closing section ("Staying current for you"):** two general sentences in a full section just before the closing band. The firm may merge them into the intro, or replace them once it approves a trust line.
- **F24, Industries group "Other":** closed 2026-12-13: the firm's new list (Q23) has no "Other" group.
- **F26, photo descriptions:** closed 2026-12-13: every picture in place has its own short description of what it shows (PR #29); no picture is described as "Industry photo" any more.

Design findings of the same review (not wording, so not for the firm), decided by the owner on 2026-12-09:

- **F16, a single team card centred alone:** no change; waiting for the firm's team details.
- **F19, pricing box colour on a light section:** built. On a light section the pricing box keeps white with the 4px tertiary line and adds the card edge and shadow (DESIGN.md §7).
- **F25, credentials under the Services overview banner:** built, the same way as on the service pages.

## To confirm with the firm

- **Industry count.** Closed 2026-12-13: the firm's new list has 41 industries and the text says "40+" (Q23, Q37).
- **The firm's name.** Closed 2026-12-15: "Shafiq Hasan CPA P.L.L.C." on the site and in the schema (D1).
- The old site's Employment page asked for a licensed CPA. Closed 2026-12-13: "No openings right now." (Q27).
- **Tax resources.** The firm wants a small area that needs little upkeep (D27); which items, under "Wanted by the firm, not built" above

## Approval and legal

- 5 review sections wait for the firm's written approval: Home "How it works" (Q34) and "Frequently asked questions", About "Who we are", the Services intro (Q33, reworded D46) and the Privacy Policy (approved 2026-12-13, open again for its new paragraph, D40). The other 16 are approved, including the Disclaimer (Q42)
- The Privacy Policy's "Third-party services" paragraph is in place (2026-12-15): the firm left the wording to the developer (D40), and it was checked against the code and `firm/third-party-services.md`. Approved with the whole Privacy Policy on 2026-12-16 (the owner: the firm's review is complete). If the site changes (a map, a booking link, analytics, the visit counter), the paragraph must be checked again
- The Disclaimer needs no further wording (D39)
- The form messages in `content/site.json` need no review by the firm (D47, 2026-12-14)

## For Phase 5 (admin): found in the Phase 4 security review (done in Phase 5)

- Done: column-level update (`status`, `staff_note`) through `lead_admin`; the audit log written inside the functions and by a trigger, never by the staff session; CSV formula cells neutralised; default privileges revoked (`20261209084355_admin_access.sql`, `05-DATABASE.md`)

## Phase 5 (admin): open

- **The firm reviews the admin's text:** every screen text is in `content/admin.json` (written for Phase 5, outside the public content gate), plus the invite and reset email templates in `08-SETUP.md`
- **Who logs in to the admin** (names and emails), and which of them are owners. Since Admin v2 Stage 5 owners invite people and reset a lost phone on the admin's Team page (`docs/runbooks/lost-phone.md`, `firm/admin-guide.md`)
- **Supabase Pro (waiting for the owner's decision, 2026-12-16):** "Time-box user sessions" 8 hours and inactivity timeout 1 hour (`08-SETUP.md`)

## Phase 6 (security): closed 2026-12-10

- Done: the admin rate limit is now one firewall rule on every POST (Hobby) and two rules on Pro at launch (owner decision D3; the owner adds them, `09-LAUNCH-CHECKLIST.md`); the public forms refuse `? & = % #` in an email address (D5); the public CSP leaves out `/admin`
- Decided not to build (D6): a per-account count of wrong 6-digit codes. The remaining risk and its controls are in `06-SECURITY.md` → "Admin"

## Phase 6 (security): open

- **Cross-Origin-Opener-Policy:** approved (D10) but left out, because the WebKit test browser does not load a cross-site link into a page that sends it (`06-SECURITY.md` → "Headers"). The owner decides whether to look again, for example with a manual check in real Safari
- **HSTS `includeSubDomains`:** at the DNS step, once the firm's subdomains are known (`09-LAUNCH-CHECKLIST.md`)
- **Secret scanning after the repo goes private (waiting for the owner's decision):** the repository is in a personal account (shcpausa) since 2026-12-16; paid secret scanning, if GitHub offers it there, or the hooks and the CI scan only (`09-LAUNCH-CHECKLIST.md`)
- **The booking link:** if the firm adds `links.booking_url` later (it is `NONE` since Q26), its origin is added to the CSP's `frame-src` by the build, and the CSP e2e spec fails on any page that the booking frame breaks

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

- Letting staff export (in Admin v2 only the owner exports)

Built after v2 (`docs/admin-v2-plan.md` P), so no longer "later":

- A weekly summary of the leads: "Leads last week" in the Monday record email (P1, 2026-12-14; numbers only, no new email or recipient)
- Note templates (ready-made texts for common notes): the owner keeps up to 20 in Settings; any member starts a note or a contact note from one (P2, 2026-12-14)
- An email to a person when a lead is assigned to them: one per action, only when another member gives them leads, at most one per person in 10 minutes, no lead details (P3, 2026-12-14)
- Automatic deletion of leads after the retention period (P4, 2026-12-15): built **off**. After its migration is pushed, an owner turns it on in Settings ("Keep form requests", 12 months for the firm's 1 year, D54). Whether the Privacy Policy should state the period is in `docs/firm/open-questions.md`

Added when Admin v2 closed (Stage 8, 2026-12-13):

- Move the daily job from Vercel Cron (`crons` in `vercel.json`) to Vercel Schedules, which Vercel says replaces Cron Jobs (existing `crons` keep working). Then the schedule can name its time zone (Central) and, on Pro, an exact time
- Firm holidays (`business.holidays`): stays empty until the firm sends its closed days (see "Decisions for this project")
- The Monday record email to a second address outside the firm (for example its IT contact), if the firm wants a copy kept by someone else
- A restore test: restore a Supabase backup to a copy once, and check "Check the record" and the fingerprints there (`docs/runbooks/restoring.md`)
- Supabase's `pg_cron`, if the site ever needs a database job that must run even when Vercel does not call; today nothing needs it

## Decisions for this project

- Accounts in the firm's name: done 2026-12-16 (see "The owner's decisions of 2026-12-16" above; D57 said info@shcpausa.com, the accounts use the firm's Gmail address)
- Access to the domain registrar / DNS for shcpausa.com and shafiqhasancpa.com (both at GoDaddy), and which provider hosts the firm's email (for SPF, DKIM, DMARC; D56 is still open)
- When the ProSites contract ends
- Who logs in to the admin (names and emails)
- The address of the Monday record email (`CHAIN_HEAD_EMAIL`, admin v2 Stage 8): ideally one the owner keeps outside this website's systems
- The visit counter counts by country too (Admin v3 pull request A, 2026-12-17): a count per day, a rough one (`docs/06-SECURITY.md`, "By country"). The owner's reading, 2026-12-17: the Privacy Policy's "pages visited, device type and approximate location" covers it; the policy is not changed. A lead later marked spam stays in its country's count. Before the counter goes on, the owner pushes `20261217064903_visits_by_country.sql` (before merging pull request A's code, which sends the new parameter).
- The visit counter (admin v2 Stage 6) was built off and turned on on 2026-12-17; it stays on (2026-12-19, above). Before it was turned on (`analytics.visit_counter` in `content/site.json`: `"off"` or `"on"`, takes effect with the next deployment), the firm added a paragraph to the Privacy Policy, in its own words, covering the facts in `docs/runbooks/visit-counter-on.md` (section 1; since Stage 8 the daily visitor codes are deleted by 9 am Central the next day). The setting has no help note in the file itself: `content/site.json` reaches every visitor's browser, so each word there costs every page
- Days the office is closed (admin v2 Stage 7, L9): `business.holidays` in `content/site.json`, a list of dates such as `"2026-12-25"`, empty today. The admin's "New for more than one business day", time to first contact and the next-business-day follow-up skip them. The firm keeps the list (each year's closed days); it takes effect with the next deployment
- Client portal: stays on the existing portal for now. Final decision at the end, when the firm's admin gives the details
