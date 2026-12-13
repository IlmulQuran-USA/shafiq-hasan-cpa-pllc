# Questions still open for the firm

Made on 2026-12-14 from `docs/10-OPEN-ITEMS.md` and the content check (`npm run content:check`). Each question says where its answer goes, so the developer can put it in place. Where the answer is the firm's own text, no wording is suggested: the firm writes it.

Please answer in writing (email is fine). When you approve a section, say so in writing too: only the firm approves its text.

## Part 1. Needed before the site can go live (5)

The site cannot launch until these five are answered. The build refuses to run on the live site while any of them is open.

1. **Privacy Policy, "Third-party services".** Which outside services should the Privacy Policy name, and in what words? The facts about each service the site uses are in `docs/firm/third-party-services.md`.
   *Goes in:* `content/pages/privacy.json`, the "Third-party services" paragraph.
2. **Home page, "How it works".** Do these steps match how the firm really works with a new client (for example the client portal and e-signing)? Please approve the section in writing, or send the changes.
   *Goes in:* `content/pages/index.json`, the "How it works" section.
3. **Home page, "Frequently asked questions".** Are all the answers correct for the firm? Please approve them in writing, or send the changes.
   *Goes in:* `content/pages/index.json`, the "Frequently asked questions" section.
4. **About page, "Who we are".** Does the firm offer the advisory services this section describes? Please approve it in writing, or send the changes.
   *Goes in:* `content/pages/about.json`, the "Who we are" section.
5. **Services page, "One firm for your accounting and tax needs".** Is the wording about tax correct and acceptable to the firm? The heading speaks of accounting and tax, but the paragraph speaks only of tax; you may want to reword it. Please approve it in writing, or send the changes.
   *Goes in:* `content/pages/services.json`, the "One firm for your accounting and tax needs" section.

## Part 2. Optional: the site can go live without these

### Links and files

6. What is the share link of the firm's Google Business Profile?
   *Goes in:* `content/site.json` → `links.google_profile`.
7. Would you like a map on the Contact page? If yes, what is the embed link (Google Maps → Share → Embed a map → the address inside `src="…"`)?
   *Goes in:* `content/site.json` → `links.map_embed_url`.
8. Can you send a real photo of Shafiq Hasan for the About page? (What shape and size: `docs/handoff/07-Photo-Requirements.md`.)
   *Goes in:* `public/images/photos/shafiq-hasan-cpa.jpg`.
9. Which tool and account made the nine generated pictures on the site, and do that tool's terms allow commercial use?
   *Goes in:* `docs/handoff/05-Images-and-Licensing.md`, "Generated pictures on the site (record)".
10. Can you send vector (SVG) files of the logo, in colour and in white?
    *Goes in:* `public/images/brand/`.
11. Would you like the official AICPA and Intuit ProAdvisor badges shown as logos instead of text? If yes, please send the official badge files.
    *Goes in:* `public/images/brand/` (and `DESIGN.md`).

### Text for pages

12. How quickly does the firm reply to a message or a call?
    *Goes in:* `content/pages/contact.json`, near the form.
13. What should visitors know about parking, the building entrance and reaching the suite?
    *Goes in:* `content/pages/contact.json`.
14. What happens in the free consultation, and what should a visitor bring or prepare?
    *Goes in:* `content/pages/free-consultation.json`.
15. On which days and at what times are free consultations held?
    *Goes in:* `content/pages/free-consultation.json`.
16. After someone sends a form, what happens next: who replies, and how soon? Should the Thank You page also link to the client portal for existing clients?
    *Goes in:* `content/pages/thank-you.json`.
17. Does the firm use an equal-opportunity line for hiring? If yes, what is its wording?
    *Goes in:* `content/pages/career.json`.
18. Would you like 3 to 5 questions and answers on the Services page, reviewed by the CPA? If yes, please send them.
    *Goes in:* `content/pages/services.json`.
19. The forms open some choices on an empty first line. Would you like a short prompt there instead (for "Industry" and for "How did you hear about us?")? If yes, what words?
    *Goes in:* `content/site.json` → `forms.labels`.
20. Nothing on the forms explains the red `*`. Would you like a short line such as a "required" key above the fields? If yes, what words?
    *Goes in:* `content/site.json` → `forms.labels`.
21. On phones, the bar at the bottom of the screen is named "Contact" for screen readers, like the footer heading. Would you like a different name for it? If yes, what?
    *Goes in:* `content/site.json` → `ui`.
22. Please review the form messages written for the website (the error messages, "Sending…", the spam-check and send-failure messages, and the email the firm receives). Are they acceptable?
    *Goes in:* `content/site.json` → `forms.labels` and `forms.email`.

### Comments on wording (no change is made unless the firm asks)

23. On each service page the breadcrumb, the small "SERVICES" label and the heading say the same thing. Would you prefer no small label on the service pages?
    *Goes in:* `content/pages/services/*.json`.
24. The small label above a heading appears on some sections and not on others. Would you like one rule for where it appears?
    *Goes in:* `content/pages/*.json`.
25. The Services page says "Free consultation", the Tax page says "Free review", and the phone bar says "Free Consult". Should these use the same words?
    *Goes in:* `content/pages/services.json`, `content/pages/services/tax.json`, `content/site.json`.
26. The firm's name is written three ways on the site: "SHAFIQ HASAN CPA PLLC", "Shafiq Hasan CPA PLLC" and "P.L.L.C." in the logo; the Google profile shows "Shafiq Hasan, CPA P.L.L.C.". Which form should the website and the search-engine information use?
    *Goes in:* `content/site.json` → `business.name` (and the page texts that spell it).
27. The Services page ends with a short section, "Staying current for you", of two general sentences. Would you like to merge it into the introduction, or keep it?
    *Goes in:* `content/pages/services.json`.
28. The Home page title is 62 characters, and Google often cuts titles after about 60. Would you like a shorter title? Several page descriptions are also short (under 100 characters). Would you like to lengthen them?
    *Goes in:* the `title` and `description` lines at the top of each file in `content/pages/`.

### Decisions

29. Would the firm like a page for each industry later?
    *Goes in:* `docs/01-PROJECT.md` (owner decisions).
30. Would the firm like a small resources area (for example a tax deadline calendar or links to IRS and Texas forms)? If yes, which items, and who keeps them current?
    *Goes in:* `docs/01-PROJECT.md`.
31. Please review the staff admin's screen texts and the invitation and password-reset emails. Are they acceptable?
    *Goes in:* `content/admin.json`, and the email templates in `docs/08-SETUP.md`.
32. Who will sign in to the staff admin, and who of them will be an owner? (Please send names and email addresses to the developer directly, not in a shared document.)
    *Goes in:* the admin's Team page, at handover.
33. To which address should the Monday record email go? Ideally one the owner keeps outside this website's systems.
    *Goes in:* the Vercel setting `CHAIN_HEAD_EMAIL` (set by the owner).
34. Should a copy of the Monday record email also go to someone outside the firm, for example the firm's IT contact?
    *Goes in:* `docs/10-OPEN-ITEMS.md` ("Admin v2: later").
35. How many months should a lead be kept?
    *Goes in:* `docs/01-PROJECT.md`.
36. Does the firm want Google Analytics? (If yes, the Privacy Policy changes.)
    *Goes in:* `docs/01-PROJECT.md`.
37. Would the firm like the site's own visit counter turned on? If yes, the firm first adds a paragraph to the Privacy Policy in its own words (the facts are in `docs/runbooks/visit-counter-on.md`, section 1).
    *Goes in:* `content/pages/privacy.json`, then `content/site.json` → `analytics.visit_counter`.
38. On which days is the office closed each year?
    *Goes in:* `content/site.json` → `business.holidays`.
39. Should the firm keep a monthly newsletter after the old site's service ends?
    *Goes in:* `docs/01-PROJECT.md`.
40. Should the client portal stay the one in use today?
    *Goes in:* `content/site.json` → `links.client_portal`.
41. When does the contract for the old site (ProSites) end?
    *Goes in:* `docs/01-PROJECT.md` and `docs/09-LAUNCH-CHECKLIST.md`.
42. In whose name should the accounts be (GitHub, Vercel, Supabase, Resend, Cloudflare)? Who has access to the domain registrar and DNS, and which company hosts the firm's email?
    *Goes in:* `docs/01-PROJECT.md` and `docs/09-LAUNCH-CHECKLIST.md`.
43. Which subdomains of shafiqhasancpa.com does the firm use (for example for email or the portal)?
    *Goes in:* `docs/09-LAUNCH-CHECKLIST.md` (the HSTS step).
44. Does the firm know of anything that still sends messages to the old address `feedbackmail.php`?
    *Goes in:* a note to the developer.
45. If the firm wants its exact map position in the search-engine information, what latitude and longitude does it confirm? (It is not guessed from the address.)
    *Goes in:* the search-engine information (structured data), added by the developer.
