# Questions still open for the firm

Made on 2026-12-14 from `docs/10-OPEN-ITEMS.md` and the content check (`npm run content:check`); updated on 2026-12-15 after the firm's second answers (each answer with its D number: `docs/handoff/03-Information-Checklist.md`), with the answered questions removed. Each question says where its answer goes, so the developer can put it in place. Where the answer is the firm's own text, no wording is suggested: the firm writes it.

Please answer in writing (email is fine). When you approve a section, say so in writing too: only the firm approves its text.

The short list of what is needed before the launch on January 1, 2027, most urgent first: `docs/firm/before-launch.md`.

Still waiting for Shafiq Hasan himself: the items of the second document whose answer was only his name (D3, D8, D11 to D15, the answers to D26, D33, D43, D44, D49, D52, D53, D55 and D58), and D56 (which company hosts the firm's email; the answer was an email address).

## Part 1. Needed before the site can go live (5)

The site cannot launch until these five are answered. The build refuses to run on the live site while any of them is open.

1. **Privacy Policy.** The firm left the "Third-party services" wording to the developer (D40); the paragraph is now on the page (dev.shafiqhasancpa.com/privacy). The CPA reviews the Privacy Policy (D38): please approve the whole policy again in writing, with this paragraph, or send the changes. The facts behind it are in `docs/firm/third-party-services.md`.
   *Goes in:* `content/pages/privacy.json`.
2. **Home page, "How it works".** Do these steps match how the firm really works with a new client (for example the client portal and e-signing)? Please approve the section in writing, or send the changes.
   *Goes in:* `content/pages/index.json`, the "How it works" section.
3. **Home page, "Frequently asked questions".** Are all the answers correct for the firm? The answer to "How do your fees work?" is now the firm's own text (D18). Please approve the section in writing, or send the changes.
   *Goes in:* `content/pages/index.json`, the "Frequently asked questions" section.
4. **About page, "Who we are".** Does the firm offer the advisory services this section describes? Please approve it in writing, or send the changes.
   *Goes in:* `content/pages/about.json`, the "Who we are" section.
5. **Services page, "One firm for your accounting and tax needs".** The paragraph is reworded to cover all five services, as the firm asked (D46): "At Shafiq Hasan CPA P.L.L.C., we offer accounting and bookkeeping, tax services, payroll services, IRS representation, and business formation and consulting. Whether you're an individual, a small business owner, or a corporation, we provide accurate, timely, and personalized service to meet your needs." Please approve this wording in writing, or send the changes.
   *Goes in:* `content/pages/services.json`, the "One firm for your accounting and tax needs" section.

## Part 2. Optional: the site can go live without these

### Links and files

6. Would you like a map on the Contact page? If yes, what is the embed link (Google Maps → Share → Embed a map → the address inside `src="…"`)?
   *Goes in:* `content/site.json` → `links.map_embed_url`.
7. Can you send a real photo of Shafiq Hasan for the About page? (What shape and size: `docs/handoff/07-Photo-Requirements.md`.)
   *Goes in:* `public/images/photos/shafiq-hasan-cpa.jpg`.
8. Which tool and account made the nine generated pictures on the site, and do that tool's terms allow commercial use?
   *Goes in:* `docs/handoff/05-Images-and-Licensing.md`, "Generated pictures on the site (record)".
9. Can you send vector (SVG) files of the logo, in colour and in white?
    *Goes in:* `public/images/brand/`.
10. Would you like the official AICPA and Intuit ProAdvisor badges shown as logos instead of text? If yes, please send the official badge files.
    *Goes in:* `public/images/brand/` (and `DESIGN.md`).

### Text for pages

11. Should the Thank You page also link to the client portal for existing clients? (The reply time is answered, D36.)
    *Goes in:* `content/pages/thank-you.json`.
12. Would you like 3 to 5 questions and answers on the Services page, reviewed by the CPA? If yes, please send them.
    *Goes in:* `content/pages/services.json`.
13. The forms open some choices on an empty first line. Would you like a short prompt there instead (for "Industry" and for "How did you hear about us?")? If yes, what words?
    *Goes in:* `content/site.json` → `forms.labels`.
14. Nothing on the forms explains the red `*`. Would you like a short line such as a "required" key above the fields? If yes, what words?
    *Goes in:* `content/site.json` → `forms.labels`.
15. On phones, the bar at the bottom of the screen is named "Contact" for screen readers, like the footer heading. Would you like a different name for it? If yes, what?
    *Goes in:* `content/site.json` → `ui`.

### Comments on wording (no change is made unless the firm asks)

16. On each service page the breadcrumb, the small "SERVICES" label and the heading say the same thing. Would you prefer no small label on the service pages?
    *Goes in:* `content/pages/services/*.json`.
17. The small label above a heading appears on some sections and not on others. Would you like one rule for where it appears?
    *Goes in:* `content/pages/*.json`.
18. The Services page ends with a short section, "Staying current for you", of two general sentences. Would you like to merge it into the introduction, or keep it?
    *Goes in:* `content/pages/services.json`.
19. The Home page title is 62 characters, and Google often cuts titles after about 60. Would you like a shorter title? Several page descriptions are also short (under 100 characters). Would you like to lengthen them?
    *Goes in:* the `title` and `description` lines at the top of each file in `content/pages/`.

### Decisions

20. Would the firm like a page for each industry later?
    *Goes in:* `docs/01-PROJECT.md` (owner decisions).
21. The firm wants a small resources area that needs little upkeep (D27). Which items should it hold (for example a tax deadline calendar or links to IRS and Texas forms)?
    *Goes in:* `docs/01-PROJECT.md`.
22. Please review the staff admin's screen texts and the invitation and password-reset emails. Are they acceptable?
    *Goes in:* `content/admin.json`, and the email templates in `docs/08-SETUP.md`.
23. Who will sign in to the staff admin, and who of them will be an owner? (Please send names and email addresses to the developer directly, not in a shared document.)
    *Goes in:* the admin's Team page, at handover.
24. To which address should the Monday record email go? Ideally one the owner keeps outside this website's systems.
    *Goes in:* the Vercel setting `CHAIN_HEAD_EMAIL` (set by the owner).
25. Should a copy of the Monday record email also go to someone outside the firm, for example the firm's IT contact?
    *Goes in:* `docs/10-OPEN-ITEMS.md` ("Admin v2: later").
26. Would the firm like the site's own visit counter turned on? If yes, the firm first adds a paragraph to the Privacy Policy in its own words (the facts are in `docs/runbooks/visit-counter-on.md`, section 1).
    *Goes in:* `content/pages/privacy.json`, then `content/site.json` → `analytics.visit_counter`.
27. On which days is the office closed each year?
    *Goes in:* `content/site.json` → `business.holidays`.
28. Should the client portal stay the one in use today?
    *Goes in:* `content/site.json` → `links.client_portal`.
29. When does the contract for the old site (ProSites) end?
    *Goes in:* `docs/01-PROJECT.md` and `docs/09-LAUNCH-CHECKLIST.md`.
30. Who has access to the domain registrar and DNS, and which company hosts the firm's email? (The accounts move to info@shcpausa.com before launch, D57; the answer to D56 was an email address, not the email host.)
    *Goes in:* `docs/01-PROJECT.md` and `docs/09-LAUNCH-CHECKLIST.md`.
31. Which subdomains of shafiqhasancpa.com does the firm use (for example for email or the portal)?
    *Goes in:* `docs/09-LAUNCH-CHECKLIST.md` (the HSTS step).
32. Does the firm know of anything that still sends messages to the old address `feedbackmail.php`?
    *Goes in:* a note to the developer.
33. If the firm wants its exact map position in the search-engine information, what latitude and longitude does it confirm? (It is not guessed from the address.)
    *Goes in:* the search-engine information (structured data), added by the developer.
34. The firm keeps a form request for 1 year (D54). The staff admin can now delete older form requests automatically once an owner turns this on in Settings ("Keep form requests"). Should the Privacy Policy say how long form requests are kept? If yes, the firm writes the sentence in its own words. (The Privacy Policy is not changed until the firm answers.)
    *Goes in:* `content/pages/privacy.json`.
