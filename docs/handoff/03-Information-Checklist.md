# 03 · Information Checklist — what the firm needs to provide

Every item below is marked **YELLOW** on the preview site (or is needed for launch). Collect the answers and give them to the IT expert, or fill in `docs/Information_Checklist.xlsx` (yellow column).

Nothing here was guessed. Where the firm's own demo file gave an answer (e.g. phone 214-256-4111, the 9 states, the 40 industries, mission and overview text), it was used as given.


## Contact & business details

| # | Information needed | Where it appears |
|---|---|---|
| 1 | Email address to show on the website (info@shcpausa.com or info@shafiqhasancpa.com?) | 404, about, career, contact + 12 more |
| 2 | WhatsApp number in international format, digits only (e.g. 12142564111 if same as main phone) | 404, about, career, contact + 12 more |
| 3 | Suite number (914 or 1020?) | 404, about, career, contact + 12 more |
| 4 | Office hours (e.g. Mon–Fri 9:00 AM–5:00 PM) | 404, about, career, contact + 12 more |
| 5 | Final website address, e.g. https://www.shafiqhasancpa.com (no trailing slash) | (site settings) |
| 6 | Office hours in schema format (e.g. Mo-Fr 09:00-17:00) — used by Google | (site settings: business.hours_schema) |
| 7 | Email address(es) that should receive website form messages | (site settings: forms.notify_email) |

## Shafiq Hasan & credentials

| # | Information needed | Where it appears |
|---|---|---|
| 8 | CPA license line (e.g. Licensed Texas CPA, License #____) | 404, about, career, contact + 12 more |
| 9 | Short bio of Shafiq Hasan: background, education, experience (3–4 sentences) | about |
| 10 | Year licensed | about |
| 11 | Years of experience (number only, e.g. 18) | about, index |
| 12 | Languages spoken (e.g. English, Bengali, Hindi) | about, index |
| 13 | Photo needed: REAL-01 → save as src/assets/img/photos/shafiq-hasan-cpa.jpg | about |

## Links & accounts

| # | Information needed | Where it appears |
|---|---|---|
| 14 | Facebook page URL, or write NONE | 404, about, career, contact + 12 more |
| 15 | LinkedIn URL, or write NONE | 404, about, career, contact + 12 more |
| 16 | Instagram URL, or write NONE | 404, about, career, contact + 12 more |
| 17 | Client portal login URL | 404, about, career, contact + 12 more |
| 18 | Online booking link (Calendly or Google Calendar appointment page) | free-consultation |
| 19 | Google rating and review count (e.g. 4.9 from 37 reviews) | index |
| 20 | List the services actually used (e.g. booking tool, form service, Google Analytics, client portal) and link to their privacy policies | privacy |

## Services & pricing

| # | Information needed | Where it appears |
|---|---|---|
| 21 | Consultation length and format (e.g. '20 minutes with Shafiq Hasan, CPA. In person or online.') | free-consultation |
| 22 | Pricing promise (e.g. 'Fixed fees quoted up front') — confirm or remove | index |
| 23 | Short answer about how fees are set (e.g. fixed fee quoted before work starts) | index |
| 24 | Pricing text for Accounting & Bookkeeping (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/accounting-bookkeeping |
| 25 | Accounting software the firm supports (e.g. QuickBooks Online, Desktop, Xero) | services/accounting-bookkeeping |
| 26 | Pricing text for Business Formation & Consulting (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/business-formation-consulting |
| 27 | Typical meeting frequency for consulting clients | services/business-formation-consulting |
| 28 | Pricing text for IRS Representation (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/irs-representation |
| 29 | Pricing text for Payroll Services (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/payroll |
| 30 | Payroll software used (e.g. Gusto, QuickBooks Payroll) | services/payroll |
| 31 | Confirm whether 1099 contractor payments are handled | services/payroll |
| 32 | Pricing text for Tax Services (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/tax |
| 33 | Confirm answer about extensions | services/tax |

## Reviews, team, industries, career

| # | Information needed | Where it appears |
|---|---|---|
| 34 | Team member name | about |
| 35 | Role | about |
| 36 | One-line description | about |
| 37 | Current job openings (title + 2–3 lines each), or write: 'No openings right now.' | career |
| 38 | Number of clients served (e.g. 500), or leave the TODO and the number will be hidden | index |
| 39 | Real client review #1 (with client permission) | index |
| 40 | Client first name | index |
| 41 | Business type | index |
| 42 | Real client review #2 | index |
| 43 | Real client review #3 | index |
| 44 | Confirm these 4 industries should be listed: Staffing Services, Security Services, Non-Profit, Funeral Services (write YES or list the ones to remove) | industries |
| 45 | Main industry #1 (e.g. Convenience Stores & Gas Stations) | industries |
| 46 | 2–3 sentences: common money problems in this industry and how the firm helps | industries |
| 47 | Main industry #2 (e.g. Restaurants) | industries |
| 48 | 2–3 sentences | industries |
| 49 | Main industry #3 (e.g. Law Firms) | industries |

## Legal pages

| # | Information needed | Where it appears |
|---|---|---|
| 50 | Any additional disclaimer text required by the firm or the Texas State Board of Public Accountancy (to be confirmed by the firm) | disclaimer |
| 51 | Date the policy is approved | privacy |

## Accounts, access and decisions

| # | Item | Why |
|---|---|---|
| 1 | Domain registrar and login owner (must be the firm) | For DNS switch on launch day |
| 2 | Hosting provider chosen (and PHP available?) | Decides form option A (PHP) or B (form service) |
| 3 | ProSites contract end date and cancellation terms | Keep until new site, email and portal work |
| 4 | Email provider for the company email | Needed for SPF/DKIM/DMARC records |
| 5 | Google account that owns the Google Business Profile |  |
| 6 | Booking tool account (Calendly / Google Calendar / Microsoft Bookings) | Firm's own account |
| 7 | Client portal: keep current one or move to another? | Current portal is a ProSites service |
| 8 | Google Analytics: yes or no? If yes, Measurement ID | Leave empty to disable |
| 9 | Who will approve the content review (name, role) | See review checklist |
| 10 | Git repository / backup location owned by the firm | For backups and future developers |

## Photos

See `docs/05-Images-and-Licensing.md`. Required: **photo of Shafiq Hasan (REAL-01)**. Recommended: hero, approach, contact, team, industry photos.

## Confirm (from earlier files)

- Phone **214-256-4111** is the main number (from the demo file). Is **214-529-3544** (shown on the old site) still used anywhere? If not, it is not used on the new site.
- Fax **214-279-0011** (old site): not shown on the new site. Tell the IT expert if it should be added.