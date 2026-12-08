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

## Decisions for this project

- Accounts in the firm's name: GitHub organization, Vercel (Pro), Supabase, Resend, Cloudflare
- Access to the domain registrar / DNS, and which provider hosts the firm's email (for SPF, DKIM, DMARC)
- When the ProSites contract ends
- Who logs in to the admin (names and emails)
- How many months a lead is kept
- Google Analytics: yes or no (if yes, the Privacy Policy changes)
- Monthly newsletter: the current one is generic content from CPA Site Solutions and its sign-up runs on their service, so it ends when ProSites is cancelled. Keep one or not?
- Client portal: stays on the existing portal for now. Final decision at the end, when the firm's admin gives the details
