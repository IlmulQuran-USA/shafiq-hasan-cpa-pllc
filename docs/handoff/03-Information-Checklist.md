# 03 · Information Checklist — what the firm needs to provide

Every item below is marked **YELLOW** on the preview site (or is needed for launch). Collect the answers and give them to the IT expert, or fill in `docs/Information_Checklist.xlsx` (yellow column).

Nothing here was guessed. Where the firm's own demo file gave an answer (e.g. phone 214-256-4111, the 9 states, the 40 industries, mission and overview text), it was used as given.


## Answers received from the firm (2026-12-13)

The firm answered the review questions on 2026-12-13. "Q" is the number of the question in the firm's review questionnaire (not the # column of the tables further down). Where the firm gave no answer, the item was **removed from the site, not guessed**. The rows of the older tables below that these answers close are marked "answered 2026-12-13" in the table that follows.

| Q | Question | The firm's answer | What changed on the site |
|---|---|---|---|
| Q1 | Email address shown on the site | info@shcpausa.com | `business.email` (every page, the forms' "reply to" text, the schema) |
| Q2 | Years of experience | 23 | `business.years_experience` = "23"; the pages show "23+" |
| Q3 | Number of clients served | 2000 | `business.clients_served` = "2000"; Home shows "2000+" |
| Q4 | CPA license line | "No need to add" | `business.license_line` = "NONE": the line is shown nowhere |
| Q5 | Year licensed | No answer | About: the fact "Licensed CPA since" removed |
| Q6 | Short bio of Shafiq Hasan | No answer | About: the bio paragraph removed |
| Q7 | Photo of Shafiq Hasan | Not sent | The photo is no longer required; About shows the profile without a photo slot. When the file arrives it shows with no code change |
| Q8 | Team members | No answer | About: the "Our team" section removed |
| Q9 | Languages spoken | English, Bengali | `business.languages` (Home "We speak your language", About facts) |
| Q10 | Pricing promise (Home, "Why choose us") | "Your Privacy Is Our Promise" | Item 2 is now "Your Privacy Is Our Promise": "Every document, return and record is protected and kept strictly confidential." with a lock icon |
| Q11 | Real client reviews | None | Home: the "What our clients say" section removed. The Google rating in the hero stays |
| Q13–Q17 | Pricing text for each of the five services | No answer | The "Pricing" section removed from all five service pages |
| Q18 | Accounting software | QuickBooks Online and Desktop | Accounting & Bookkeeping FAQ: "Yes. We support QuickBooks Online and QuickBooks Desktop." |
| Q19 | Payroll software | QuickBooks Payroll | Payroll FAQ: "We use QuickBooks Payroll." |
| Q20 | 1099 contractor payments | Yes | Payroll FAQ: "Yes. We handle 1099 contractor payments." |
| Q21 | How fees are set | The firm wrote the answer | Home FAQ "How do your fees work?": the firm's text, word for word |
| Q22 | Meeting frequency for consulting clients | Depends on the client: usually monthly or quarterly, anytime as needed | Business Formation & Consulting FAQ: "Meeting frequency depends on the client's needs — usually monthly or quarterly, and anytime as needed." |
| Q23 | The industries list | Six new groups (41 industries) | `industries` in `site.json` replaced; the Industries page, the Home grid and the forms' Industry list follow it. Old leads keep the text they were sent with |
| Q24 | Industry highlights (2–3 sentences each) | "Skip the industry descriptions" | Industries: the "Industries we know well" section removed |
| Q25 | Consultation length and format | No answer | Free Consultation: the banner's text line removed |
| Q26 | Online booking link | No answer | Free Consultation: the "Pick a time" booking section removed; `links.booking_url` = "NONE". The call-back form stays |
| Q27 | Current job openings | None | Career: "No openings right now." (the resume line stays) |
| Q28 | Date the Privacy Policy is approved | No date | Privacy Policy: the "Last updated" line removed |
| Q30 | Extra disclaimer text (Texas State Board) | Nothing to add | Disclaimer: the last (empty) paragraph removed |
| Q36, Q38, Q43–Q47 | Address, fax, hours, the nine states, the Google rating, the client portal link, Facebook | Confirmed, unchanged | Nothing changed |
| Q37 | "40 industries" | "40+" | "40+" on Home (stats, "View all 40+ industries", "9 states, 40+ industries") and Industries ("40+ industries") |
| Q47 | Social profiles | Facebook only | `links.instagram` = "NONE": no Instagram link anywhere |
| Q48 | Where form messages are sent | info@shcpausa.com | `forms.notify_email`; set `LEADS_NOTIFY_EMAIL` in Vercel to the same address at launch |
| (no number) | The answer about tax extensions | No answer | Tax Services FAQ: the question "Can you file an extension?" removed |

Review approvals (Q31, Q32, Q33, Q34, Q35, Q40, Q41, Q42) are recorded in `04-Content-Review-Checklist.md`.

Still open after these answers: the Privacy Policy's "Third-party services" sentence (the site does use outside services; the firm has to approve that sentence), and four sections awaiting review (see `04-Content-Review-Checklist.md`).


## Contact & business details

| # | Information needed | Where it appears |
|---|---|---|
| 1 | Email address to show on the website (info@shcpausa.com or info@shafiqhasancpa.com?) | 404, about, career, contact + 12 more · **answered 2026-12-13 (Q1)** |
| 2 | WhatsApp number in international format, digits only (e.g. 12142564111 if same as main phone) | 404, about, career, contact + 12 more |
| 3 | Suite number (914 or 1020?) | 404, about, career, contact + 12 more |
| 4 | Office hours (e.g. Mon–Fri 9:00 AM–5:00 PM) | 404, about, career, contact + 12 more |
| 5 | Final website address, e.g. https://www.shafiqhasancpa.com (no trailing slash) | (site settings) |
| 6 | Office hours in schema format (e.g. Mo-Fr 09:00-17:00) — used by Google | (site settings: business.hours_schema) |
| 7 | Email address(es) that should receive website form messages | (site settings: forms.notify_email) · **answered 2026-12-13 (Q48)** |

## Shafiq Hasan & credentials

| # | Information needed | Where it appears |
|---|---|---|
| 8 | CPA license line (e.g. Licensed Texas CPA, License #____) | 404, about, career, contact + 12 more · **answered 2026-12-13 (Q4)** |
| 9 | Short bio of Shafiq Hasan: background, education, experience (3–4 sentences) | about · **answered 2026-12-13 (Q6)** |
| 10 | Year licensed | about · **answered 2026-12-13 (Q5)** |
| 11 | Years of experience (number only, e.g. 18) | about, index · **answered 2026-12-13 (Q2)** |
| 12 | Languages spoken (e.g. English, Bengali, Hindi) | about, index · **answered 2026-12-13 (Q9)** |
| 13 | Photo needed: REAL-01 → save as src/assets/img/photos/shafiq-hasan-cpa.jpg | about · **answered 2026-12-13 (Q7)** |

## Links & accounts

| # | Information needed | Where it appears |
|---|---|---|
| 14 | Facebook page URL, or write NONE | 404, about, career, contact + 12 more |
| 15 | LinkedIn URL, or write NONE | 404, about, career, contact + 12 more |
| 16 | Instagram URL, or write NONE | 404, about, career, contact + 12 more · **answered 2026-12-13 (Q47)** |
| 17 | Client portal login URL | 404, about, career, contact + 12 more |
| 18 | Online booking link (Calendly or Google Calendar appointment page) | free-consultation · **answered 2026-12-13 (Q26)** |
| 19 | Google rating and review count (e.g. 4.9 from 37 reviews) | index |
| 20 | List the services actually used (e.g. booking tool, form service, Google Analytics, client portal) and link to their privacy policies | privacy |

## Services & pricing

| # | Information needed | Where it appears |
|---|---|---|
| 21 | Consultation length and format (e.g. '20 minutes with Shafiq Hasan, CPA. In person or online.') | free-consultation · **answered 2026-12-13 (Q25)** |
| 22 | Pricing promise (e.g. 'Fixed fees quoted up front') — confirm or remove | index · **answered 2026-12-13 (Q10)** |
| 23 | Short answer about how fees are set (e.g. fixed fee quoted before work starts) | index · **answered 2026-12-13 (Q21)** |
| 24 | Pricing text for Accounting & Bookkeeping (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/accounting-bookkeeping · **answered 2026-12-13 (Q13–Q17)** |
| 25 | Accounting software the firm supports (e.g. QuickBooks Online, Desktop, Xero) | services/accounting-bookkeeping · **answered 2026-12-13 (Q18)** |
| 26 | Pricing text for Business Formation & Consulting (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/business-formation-consulting · **answered 2026-12-13 (Q13–Q17)** |
| 27 | Typical meeting frequency for consulting clients | services/business-formation-consulting · **answered 2026-12-13 (Q22)** |
| 28 | Pricing text for IRS Representation (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/irs-representation · **answered 2026-12-13 (Q13–Q17)** |
| 29 | Pricing text for Payroll Services (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/payroll · **answered 2026-12-13 (Q13–Q17)** |
| 30 | Payroll software used (e.g. Gusto, QuickBooks Payroll) | services/payroll · **answered 2026-12-13 (Q19)** |
| 31 | Confirm whether 1099 contractor payments are handled | services/payroll · **answered 2026-12-13 (Q20)** |
| 32 | Pricing text for Tax Services (e.g. 'Starts at $___ per month' or 'Fixed fee after a free review') | services/tax · **answered 2026-12-13 (Q13–Q17)** |
| 33 | Confirm answer about extensions | services/tax · **answered 2026-12-13 (no answer: question removed)** |

## Reviews, team, industries, career

| # | Information needed | Where it appears |
|---|---|---|
| 34 | Team member name | about · **answered 2026-12-13 (Q8)** |
| 35 | Role | about · **answered 2026-12-13 (Q8)** |
| 36 | One-line description | about · **answered 2026-12-13 (Q8)** |
| 37 | Current job openings (title + 2–3 lines each), or write: 'No openings right now.' | career · **answered 2026-12-13 (Q27)** |
| 38 | Number of clients served (e.g. 500), or leave the TODO and the number will be hidden | index · **answered 2026-12-13 (Q3)** |
| 39 | Real client review #1 (with client permission) | index · **answered 2026-12-13 (Q11)** |
| 40 | Client first name | index · **answered 2026-12-13 (Q11)** |
| 41 | Business type | index · **answered 2026-12-13 (Q11)** |
| 42 | Real client review #2 | index · **answered 2026-12-13 (Q11)** |
| 43 | Real client review #3 | index · **answered 2026-12-13 (Q11)** |
| 44 | Confirm these 4 industries should be listed: Staffing Services, Security Services, Non-Profit, Funeral Services (write YES or list the ones to remove) | industries · **answered 2026-12-13 (Q23)** |
| 45 | Main industry #1 (e.g. Convenience Stores & Gas Stations) | industries · **answered 2026-12-13 (Q24)** |
| 46 | 2–3 sentences: common money problems in this industry and how the firm helps | industries · **answered 2026-12-13 (Q24)** |
| 47 | Main industry #2 (e.g. Restaurants) | industries · **answered 2026-12-13 (Q24)** |
| 48 | 2–3 sentences | industries · **answered 2026-12-13 (Q24)** |
| 49 | Main industry #3 (e.g. Law Firms) | industries · **answered 2026-12-13 (Q24)** |

## Legal pages

| # | Information needed | Where it appears |
|---|---|---|
| 50 | Any additional disclaimer text required by the firm or the Texas State Board of Public Accountancy (to be confirmed by the firm) | disclaimer · **answered 2026-12-13 (Q30)** |
| 51 | Date the policy is approved | privacy · **answered 2026-12-13 (Q28)** |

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