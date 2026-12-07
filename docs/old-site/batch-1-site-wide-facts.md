Meanwhile, I'll pull the contact and client-portal page bodies.

# BATCH 1: SITE-WIDE PARTS AND KEY FACTS

I worked in a second tab, titled "Richardson, TX CPA Firm | Site Map Page | Shafiq Hasan CPA PLLC". It now shows scrambled working text because I use it as a scratch area; please leave it open for Batches 2 and 3. No form was submitted and nothing was logged into.

All URLs below start with `https://www.shafiqhasancpa.com` unless a full external address is shown.

## 1A. Every internal page

### Main menu (header of every page; seen on `/` and `/about.php`)

**Home** — `/index.php` (resolves to `/`)

**About** — `/about.php`
- Our Values — `/firmprofile.php`
- Employment Opportunities — `/employment_opportunities.php`
- Blog — `/blog.php`

**Services** — `/services.php`
- Services For Individuals — `/indservices.php`
  - Personal Financial Planning — `/personalfinplan.php`
  - Retirement Planning — `/retirementplanning.php`
  - Estate Planning — `/estateplan.php`
  - Elder Care — `/eldercare.php`
- Business Services — `/bizservices.php`
  - Small Business Accounting — `/smallbiz.php`
  - Payroll — `/payrollservice.php`
  - Part-Time CFO Services — `/cfoservices.php`
  - Audits - Reviews - Compilations — `/auditing.php`
  - Forensic Accounting — `/forensic_accounting.php`
  - Cash Flow Management — `/cashmanagement.php`
  - Bank Financing — `/bankfinancing.php`
  - Business Valuation — `/valuation.php`
  - Strategic Business Planning — `/bizplan.php`
  - Succession Planning — `/succession.php`
  - New Business Formation — `/formation.php`
  - Non-Profit Organizations — `/nonprofit.php`
  - Internal Controls — `/internalcontrols.php`
  - Litigation Support — `/litigation_support.php`
- Tax Services — `/taxservices.php`
  - Tax Preparation — `/taxprep.php`
  - Tax Planning — `/taxplanning.php`
  - Tax Problems — `/irs-problemshome.php`
    - IRS Audit Representation — `/irs-representation.php`
    - Non-Filed Tax Returns — `/irs-nonfiledreturns.php`
    - Back Taxes Owed — `/irs-backtaxes.php`
    - Payroll Tax Problems — `/irs-payrolltax.php`
    - IRS Liens — `/irs-taxliens.php`
    - IRS Levies — `/irs-taxlevies.php`
    - IRS Wage Garnishment — `/irs-garnishment.php`
    - IRS Seizures — `/irs-taxseizures.php`
    - IRS Payment Plan — `/irs-paymentplan.php`
    - Offer In Compromise — `/irs-offercompromise.php`
    - Bankruptcy — `/irs-taxbankruptcy.php`
    - Innocent Spouse Relief — `/irs-spouse.php`
    - Get Your IRS File — `/irs-files.php`
- QuickBooks Services — `/qbmain.php`
  - Why QuickBooks — `/whyquickbooks.php`
  - QuickBooks Setup — `/quickbookssetup.php` (returns "403 Forbidden")
  - QuickBooks Training — `/qbtraining.php`
  - QuickAnswers — `/quickanswers.php`
  - QuickTune-up — `/quicktuneup.php`
  - QuickBooks Tips — `/quickbookstips.php`
  - Buy QuickBooks and Save — `/buyquickbooks.php` (redirects to `/qbmain.php`)

**Newsletter** — `/newsletter.php`
- This Month's Newsletter — `/newsletter.php`
- Previous Newsletters — `/archive.php`
- Today's News and Weather — `/dailynews.php`

**Guides** — `/reports.php`
- Life Events — `/life-events.php`
- Business Strategies — `/business-strategies.php`
- Investment Strategies — `/investment-strategies.php`
- Tax Strategies for Business Owners — `/taxstrategies-businessowners.php`
- Tax Strategies for Individuals — `/taxstrategies-individuals.php`
- Frequently Asked Questions — `/frequently-asked-questions.php`

**Tax Center** — `/taxcenter2.php`
- Track Your Refund — `/taxrefunds.php`
- Tax Due Dates — `/taxduedates.php`
- Tax Rates — `/taxrates2.php`
- IRS Tax Forms and Publications — `/taxpublications.php`
- Record Retention Guide — `/taxretention.php`
- State Tax Forms — `/statetaxforms.php`
- 1040 Tax Calculator — external: `http://www.cpasitesolutions.com/content/calcs/Tax1040.html`

**Resources** — `/resources.php`
- Financial Calculators — `/calc-section.php`
- Client Portal — `/clientportal.php`
- SecureSend — `/quick-send.php`
- Recommended Books — `/books.php`
- Internet Links — `/links.php`
- News and Weather — `/dailynews.php`

**Contact** — `/contact.php`

### Pages listed only on `/sitemap.php` (not in the menu)

- Calculators — `/calc-section.php` (own top-level line on the sitemap)
- Security Measures — `/securitymeasures.php` (under Resources)
- Footer Pages — `/footerpages.php`
  - Search — `/search.php`
  - Site Map — `/sitemap.php`
  - Privacy Policy — `/privacy.php`
  - Disclaimer — `/disclaimer.php`
  - Subscribe Lightbox — `/lb-subscribe.php`

### Link text that differs between menu and sitemap

| Menu text | Sitemap text | URL |
|---|---|---|
| Guides | Financial Guides | `/reports.php` |
| QuickTune-up | QuickTuneup | `/quicktuneup.php` |
| IRS Tax Forms and Publications | Tax Forms & Publications | `/taxpublications.php` |
| Contact | Contact Us | `/contact.php` |

### Other internal URLs found (not in the menu or sitemap)

- `/taxproblems.php` — linked from the Home page FAQ "Learn More..."; returns 404.
- `/blog.php?view=all` and `/rssfeed.php` — linked from `/blog.php` (the feed also from `/newsletter.php`).
- 127 query-string sub-pages under the guide, tips, archive and calculator pages:

| Parent page | Count | Pattern |
|---|---|---|
| `/quickbookstips.php` | 6 | `?cat=…` |
| `/archive.php` | 8 | `?archive=042026` to `112026` |
| `/life-events.php` | 20 | `?catid=…` |
| `/business-strategies.php` | 5 | `?catid=…` |
| `/investment-strategies.php` | 23 (+7 `/calcloader.php?calc=…`) | `?item=…` |
| `/taxstrategies-businessowners.php` | 10 | `?item=…` |
| `/taxstrategies-individuals.php` | 25 | `?item=…` |
| `/frequently-asked-questions.php` | 10 | `?catid=…` |
| `/calc-section.php` | 13 | `?id=…&category=…` |

There is no staff, team or "Our Team" page: not found on site.

## 1B. Header, sidebar and footer

**Firm name, exactly as written:** `Shafiq Hasan CPA PLLC`

**Logo**
- Image URL: `https://cp7.cpasitesolutions.com/~shafiqha/images/566-logo.png`
- Text inside the image: "Shafiq Hasan CPA PLLC" with "Certified Public Accountant" below it.
- Links to `index.php`. Its alt text is the tab title of whichever page it is on.

**Top bar (every page)**
- Social icons, each opening in a new tab:
  - `fa-facebook`, title "Facebook" → `http://www.facebook.com`
  - `fa-twitter`, title "Twitter" → `http://www.twitter.com`
  - `fa-linkedin`, title "Linkedin" → `http://www.linkedin.com`
  - These are the networks' generic home pages. A firm profile URL: not found on site.
- `free consultation` — no URL; opens the "Contact Us" pop-up form.
- `info@shafiqhasancpa.com` → `mailto:info@shafiqhasancpa.com`
- `214-256-4111` → `tel:214-256-4111`

**Header**
- Inner pages show the phone again as a heading: `214-256-4111`.
- A `CONNECT` button and a menu toggle button (mobile).
- Home page only: heading `Shafiq Hasan CPA PLLC`, line `Growth. Ideas. Solutions.`, slider image `/images/galleries/style/566/feature-1-bw.jpg` (alt "More than Just Numbers").

**Sidebar (inner pages; seen on `/about.php` and `/firmprofile.php`)**
- Button: `Subscribe to Newsletter` (opens the "Email Updates" pop-up).
- `In This Section:` — a script fills in the current section's links. On `/firmprofile.php` it shows About, Our Values, Employment Opportunities, Blog.
- `Contact Us` form: fields Name, Email, Phone, Comments (the words sit inside the boxes), button `Send`. It posts to `feedbackmail.php`; the hidden recipient is `info@shafiqhasancpa.com`. No field is marked required in the HTML.
- `Featured Articles` — heading only; no articles appeared when I loaded the page.
- `About Shafiq Hasan CPA PLLC` — "Our firm is one of the leading firms in the area. By combining our expertise, experience and the energy of our staff, each client receives close personal and professional attention." Link `Read More` → `firmprofile.php`.

**Address block at the bottom of the main content (78 inner pages, e.g. `/about.php`)**

> Shafiq Hasan CPA PLLC
> 100 North Central Expressway, Suite 1020
> Richardson, TX, 75080
> **Phone: 214-529-3544**
> info@shafiqhasancpa.com

**Footer (every page)**
- Column 1 heading: `Quick Links` on the Home page, `Client Center` on inner pages. Links are the same on both:
  - Financial Calculators → `calc-section.php`
  - Send Us A File → `quick-send.php`
  - Track Your Refund → `taxrefunds.php`
  - IRS Tax Forms → `taxpublications.php`
  - State Tax Forms → `statetaxforms.php`
  - Tax Due Dates → `taxduedates.php`
- Column 2 `Portal Login`: fields `E-Mail`, `Password`, button `Login`. Posts to `https://www.securefirmportal.com/Account/Login/18672`.
- Column 3 `Contact Us`:

> Shafiq Hasan CPA PLLC
> 100 North Central Expressway, Suite 914
> Richardson, TX 75080
> Phone: 214-256-4111
> Fax: 214-279-0011
> info@shafiqhasancpa.com

- Column 4 `Newsletter`: "Subscribe to our newsletter to receive news, updates, and valuable tips." One field with placeholder `Enter your email address`, button `Subscribe`. Posts to `https://www.cpaemailmarketing.com/client/campsub.php`.

**Copyright bar (every page)**
- `© Shafiq Hasan CPA PLLC` (no year shown)
- Login → `https://www.securefirmportal.com/Account/Login/18672`
- Search → `search.php`
- Site Map → `sitemap.php`
- Privacy Policy → `privacy.php`
- Disclaimer → `disclaimer.php`

**Pop-ups (every page)**
- `Contact Us`: Name, Email, Phone, Comments, `Send`.
- `Email Updates`: `Enter your email address`, `Subscribe`.
- `Portal Login`: `E-Mail`, `Password`, `Login`.
- The Home page intro also has buttons `Subscribe` and `Login` that open these.

**Newsletter signup page `/lb-subscribe.php`:** headings `Subscribe` and `To Our Emailed Newsletter`, one field labelled `Email Address`, an image submit button.

**Badges (Home page only, above the footer; no links, no alt text)**

| Image URL | What the image shows |
|---|---|
| `/images/galleries/style/561/seal-quickbooks-min.jpg` | Intuit Certified ProAdvisor QuickBooks |
| `/images/galleries/style/561/seal-aicpa-min.jpg` | Member of AICPA |
| `/images/galleries/style/561/seal-bbb-min.jpg` | "POWERED BY CPASiteSolutions" (the file is named "bbb" but it is not a BBB seal) |
| `/images/galleries/style/561/seal-afn-min.jpg` | Accountant Finder Network |

**Office hours:** not found on site.

## 1C. Fact table

| Item | Value | Page URL | Location |
|---|---|---|---|
| Email | info@shafiqhasancpa.com | every page | top bar, footer, bottom-of-content block, hidden form recipient |
| Email | info@shafiqhasancpa.com | `/` | intro section; "Get in touch with us at info@shafiqhasancpa.com or call us at 214-256-4111." |
| Email | info@shafiqhasancpa.com | `/contact.php`, `/employment_opportunities.php` | body |
| Other email addresses | not found on site | | |
| Phone — **CONFLICT** | 214-256-4111 | every page | top bar, footer; header on inner pages |
| Phone — **CONFLICT** | 214-256-4111 | `/` | intro; "Please call us at 214-256-4111 today…" |
| Phone — **CONFLICT** | 214-256-4111 | `/contact.php` | body, top address |
| Phone — **CONFLICT** | 214-529-3544 | 78 inner pages, e.g. `/about.php`, `/contact.php` | bottom-of-content block |
| Fax | 214-279-0011 | every page | footer |
| Fax | "Fax resume and references to 214-279-0011 or email info@shafiqhasancpa.com." | `/employment_opportunities.php` | body |
| Third-party phone | "please call CPA Websites Solutions at 800-896-4500." | `/disclaimer.php` | body |
| WhatsApp number | not found on site | | |
| Address — **CONFLICT** | 100 North Central Expressway, Suite 914, Richardson, TX 75080 | every page | footer |
| Address — **CONFLICT** | 100 North Central Expressway, Suite 914, Richardson, TX, 75080 | `/contact.php` | body, top address |
| Address — **CONFLICT** | 100 North Central Expressway, Suite 914, Richardson, TX 75080 | `/employment_opportunities.php` | body |
| Address — **CONFLICT** | Suite 914 | `/` | Google map embed, "Contact Us" section |
| Address — **CONFLICT** | "100 N Central Expy #914, Richardson, TX 75080" | `/contact.php` | Google map embed |
| Address — **CONFLICT** | 100 North Central Expressway, Suite 1020, Richardson, TX, 75080 | 78 inner pages, e.g. `/about.php` | bottom-of-content block |
| Office hours and days | not found on site | | |
| CPA license statement | "We are a full-service CPA firm licensed in TX." | `/` | intro section |
| License number | not found on site | | |
| Year founded | not found on site | | |
| Years in business | "Our team has been helping clients in the Richardson, TX area for years." (no number) | `/` | "Get To Know Us" box |
| Years in business | "we've been serving the CPA needs of Richardson, TX and the surrounding areas for years." (no number) | `/` | "Contact Us" section |
| Years of experience | not found on site | | |
| Shafiq Hasan: title, biography, education, credentials, memberships, languages | not found on site; the name appears only inside "Shafiq Hasan CPA PLLC" | | |
| Other staff or team members | not found on site | | |
| Areas served | "Richardson, TX area"; "Richardson, TX and the surrounding areas" | `/` | as above |
| States served | "licensed in TX" | `/` | intro section |
| Client types | "business owners, executives, and independent professionals" | `/` | intro; "Learn About…" section |
| Client types | "We offer services for business owners, executives, and individuals." | `/` | "Get Help" box |
| Client types | "We offer a broad range of services for business owners and independent professionals." | `/` | "Who We Serve" box |
| Client types | Non-Profit Organizations; "Churches" and "other Religious Organizations" | `/nonprofit.php` | body |
| Fee wording | "We are affordable, experienced, and friendly." | `/` | intro section |
| Fee wording | "Our rates are affordable." | `/` | "Learn About…" section |
| Fee wording | "very efficient, affordable, and of course, extremely discreet" | `/`, `/taxservices.php`, `/irs-problemshome.php` | body |
| Fee wording | "Our prices are very affordable." | `/payrollservice.php` | body |
| Free consultation | "free consultation" | every page | top bar |
| Free consultation | "we'll be happy to offer you a free consultation" | `/` | "Information at Your Fingertips" section |
| Free consultation | "We will happily offer you a free consultation to determine how we can best serve you." | `/` | "Contact Us" section |
| Free consultation | "free initial consultation" | `/forensic_accounting.php` | body |
| Free consultation | "free consultation" wording also on about 30 service and IRS pages | e.g. `/smallbiz.php`, `/irs-backtaxes.php` | body (full text comes in Batch 3) |
| Guarantee | "100% Money Back Guarantee: If we cannot adequately resolve your problem or question, your money will be refunded 100%, guaranteed." | `/quickanswers.php` | body |
| Fixed fee or price figures | not found on site | | |
| Testimonial-style quotes (no client name, no date) | "Shafiq Hasan CPA PLLC is one of the leading firms in the area." | `/` | quote band |
| | "With Shafiq Hasan CPA PLLC, each client receives close personal and professional attention." | `/` | quote band |
| | "Shafiq Hasan CPA PLLC is professional and responsive." | `/` | quote band |
| | "Shafiq Hasan CPA PLLC is known for quality service." | `/` | quote band |
| Named client reviews | not found on site | | |
| Google rating, review count, Google Business Profile link | not found on site (only map embeds) | | |
| Online booking link | not found on site | | |
| Payment methods or online payment link | not found on site | | |
| Client portal login | `https://www.securefirmportal.com/Account/Login/18672` | every page; `/clientportal.php` | footer form, copyright bar "Login", pop-up; body form |
| Client portal registration | `https://www.securefirmportal.com/Account/Register/18672` | `/clientportal.php`, `/quick-send.php` | body |
| Portal provider | "CPA Site Solutions, who hosts our Client Portal" | `/securitymeasures.php` | body |
| Portal instructions | "To start using the client portal please log in above or register here." | `/clientportal.php` | body |
| Portal instructions | "To send a file without creating an account use the SecureSend page." (→ `quick-send.php`) | `/clientportal.php` | body |
| Portal video | `//www.youtube.com/embed/3Jwe9gge4ZM?rel=0&showinfo=0` | `/clientportal.php` | body |

## Batch 1 status

**Pages done:** the site-wide parts were read from `/`, `/about.php`, `/firmprofile.php`, `/sitemap.php`, `/contact.php`, `/clientportal.php` and `/lb-subscribe.php`. The fact search ran across all 80 pages that loaded.

**Conflicts so far**
- Suite 914 (footer, Contact body, Employment body, both maps) versus Suite 1020 (bottom-of-content block on 78 inner pages). `/contact.php` and `/employment_opportunities.php` show both on the same page.
- Phone 214-256-4111 (top bar, header, footer, Home, Contact body) versus 214-529-3544 (bottom-of-content block). `/contact.php` shows both.
- ZIP line punctuation: "Richardson, TX 75080" (footer) versus "Richardson, TX, 75080" (Contact body and bottom block).
- Footer column heading: "Quick Links" (Home) versus "Client Center" (inner pages).

**Pages that failed**
- `/quickbookssetup.php` — "403 Forbidden" on three attempts.
- `/taxproblems.php` — 404 (linked from the Home FAQ).
- `/buyquickbooks.php` — redirects to `/qbmain.php`, so it has no content of its own.

