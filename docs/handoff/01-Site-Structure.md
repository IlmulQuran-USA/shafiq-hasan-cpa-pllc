# 01 · Website Structure — Pages, Sections and Purpose

## Menu (kept short)

**HOME · ABOUT · SERVICES ▾ · INDUSTRIES · CONTACT** · search icon · **FREE CONSULTATION** (red button)

Services dropdown: Accounting & Bookkeeping · Tax Services · Payroll Services · IRS Representation · Business Formation & Consulting.
Footer only: Career · Privacy Policy · Disclaimer · Client Login.

## Site map

| # | Page | URL | Content file | Purpose |
|---|---|---|---|---|
| 1 | Home | `/` | `content/pages/index.json` | First impression: who we are, services, industries, trust, and get consultation requests. |
| 2 | About | `/about/` | `about.json` | Mission, company overview, Shafiq Hasan, values, team — builds trust. |
| 3 | Services | `/services/` | `services.json` | Overview of all services; sends visitors to the right service page. |
| 3a | Accounting & Bookkeeping | `/services/accounting-bookkeeping/` | `services/accounting-bookkeeping.json` | Monthly books, financial statements, QuickBooks, non-profit accounting. |
| 3b | Tax Services | `/services/tax/` | `services/tax.json` | All tax services from the firm's list. |
| 3c | Payroll Services | `/services/payroll/` | `services/payroll.json` | Payroll processing and payroll tax filings. |
| 3d | IRS Representation | `/services/irs-representation/` | `services/irs-representation.json` | IRS letters, audits, back taxes, payment plans. |
| 3e | Business Formation & Consulting | `/services/business-formation-consulting/` | `services/business-formation-consulting.json` | Starting a business, cash flow, loans, advice. |
| 4 | Industries | `/industries/` | `industries.json` (+ list in `site.json`) | Shows the 40 industries served. |
| 5 | Contact | `/contact/` | `contact.json` | Full contact form, phone, WhatsApp, email, address, hours, states served. |
| 6 | Free Consultation | `/free-consultation/` | `free-consultation.json` | Online booking calendar + call-back form. Main goal page. |
| 7 | Career | `/career/` | `career.json` | Job openings (footer link). |
| 8 | Privacy Policy | `/privacy/` | `privacy.json` | Required legal page (draft — needs review). |
| 9 | Disclaimer | `/disclaimer/` | `disclaimer.json` | Required legal page (draft — needs review). |
| 10 | Thank You | `/thank-you/` | `thank-you.json` | Shown after a form is sent (not indexed by Google). |
| 11 | 404 | `/404.html` | `404.json` | "Page not found" page. |

## Parts on every page

| Part | Purpose |
|---|---|
| Top bar (desktop) | Phone, WhatsApp, email, social links, Client Login — fast contact. |
| Header + menu | Logo, 5 menu items, search, Free Consultation button. Stays at the top when scrolling. |
| Mobile menu + bottom bar | On phones: menu button, and a fixed bar with **Call · WhatsApp · Free Consult**. |
| Call-to-action band | Red band before the footer: "Ready to get started?" + buttons. (Not on Contact / Free Consultation pages.) |
| Footer | Short description, license line, service links, quick links, contact details, copyright. |

## Home page sections (top to bottom)

| # | Section | Purpose |
|---|---|---|
| 1 | Hero | Clear headline, short explanation, two buttons, trust line. Background: drawn Dallas-style skyline until a photo (AI-01) is added. |
| 2 | Numbers band | Real numbers only (years, clients, states, industries). Unknown numbers are hidden on the live site. |
| 3 | Who we are | The firm's own description of its services. |
| 4 | Counting is our passion | Firm's approach + quote from Shafiq Hasan. |
| 5 | Our CPA services | 6 cards linking to service pages. |
| 6 | Industries we serve | 10 industry tiles + link to all 40. |
| 7 | How it works | 4 simple steps — reduces worry about getting started. |
| 8 | Why choose us | 6 reasons (claims must be confirmed). |
| 9 | Client reviews | Real reviews only — hidden on live site until provided. |
| 10 | Serving clients across the U.S. | 9 states + office address. |
| 11 | FAQ | Answers common questions before contact. |
| 12 | Short contact form | Easy way to send a message. |

## Service page template (same for all 5)

| Section | Purpose |
|---|---|
| Banner | Service name + city (helps local search) + Free Consultation button. |
| Sound familiar? | Problems in the client's own words. |
| What's included | Clear list of what the service covers. |
| How it works | 3 steps. |
| Pricing | Starting price or "fixed fee after free review" (to be provided). |
| Questions | Service FAQ (needs CPA review). |

## Other pages

- **About:** banner → mission → company overview → Meet Shafiq Hasan (required photo + bio) → values → team (hidden until provided).
- **Industries:** banner → all 40 industries in 6 groups → "don't see yours?" → 3 highlight blocks (hidden until provided).
- **Contact:** banner → full form + contact details → states served.
- **Free Consultation:** banner → booking calendar (embedded from the booking link) → call-back form → call/WhatsApp buttons.

Layout drawings: `docs/design/wireframes/` (home, about, services, service template, industries, contact, free consultation, global).
