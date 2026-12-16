# 04 · Content Review Checklist (human review before publishing)

**Status 2026-12-13:** the firm approved 17 of the 21 sections in writing (question numbers in the Reviewer column; the answers are in `03-Information-Checklist.md`). Each approved section carries `"reviewed": true`. Four are still open: rows 1, 6, 9 and 11.

**Status 2026-12-15 (the firm's second answers, D numbers in `03-Information-Checklist.md`):** no section was approved. One went back to waiting: the Privacy Policy (row 10), because its "Third-party services" paragraph is new legal text written by the developer (D40); the CPA reviews it (D38). Five sections are now open: rows 1, 6, 9, 10 and 11. Changed in still-open sections: row 9, the answer to "How do your fees work?" is now the firm's own text (D18); row 11, the paragraph is reworded to cover all five services, as the firm asked (D46), and waits for the firm's approval of the new wording. Changed in an approved section: row 21, the question "Can you file an extension?" is back (D23) with an answer written from the firm's reply; the section keeps its approval of 2026-12-13, so the firm should check the new answer. The firm's name is now written "Shafiq Hasan CPA P.L.L.C." (D1) in rows 1, 10 and 11; that changes no approval. The Privacy Policy (row 10): besides the name, the "Third-party services" TODO is replaced by the developer's paragraph (D40), and the section waits for the CPA's approval again.

**Status 2026-12-16:** the owner stated that the firm has reviewed the whole site and that every text stays where it is and as it is. The five open sections (rows 1, 6, 9, 10 and 11) are approved and carry `"reviewed": true`; no wording changed. All 21 sections are approved. The statement covers the new texts of the 2026-12-15 round listed below as well.

New in this round, without a review flag, for the firm to check (sentences and headings that are not the firm's own words):

- Tax Services FAQ (row 21): the answer "Yes. We file extensions for our clients, and there is no fee for an extension." (from D23)
- Thank You: "We received your message and will reply within one business day." (the firm's D36 put into the existing sentence)
- Services intro (row 11): the new paragraph (D46)
- Free Consultation: the heading "What to expect" and the line "To book your free consultation, call 945-230-8904 or email info@shcpausa.com." (from D31); the two other paragraphs are the firm's (D35, D32)
- Contact: the heading "Visiting our office" (the paragraph is the firm's, D37)
- The five service pages: the "Pricing" heading is the one the section always had; the text is the firm's (D17)
- Footer and desktop top bar: the link label "Google reviews" (D30)
- Privacy Policy (row 10): the "Third-party services" paragraph, written by the developer from `docs/firm/third-party-services.md` (D40): "We use a small number of outside companies to run this website. Vercel hosts the website and, like any web host, receives your IP address and browser details when you open a page. Cloudflare Turnstile checks that our forms are used by a person and not by a spam program; when a form comes into view on your screen or you start to use it, Cloudflare receives your IP address and browser details. When you send a form, the details you typed are sent to us by email through Resend and stored in our database at Supabase, so that our staff can reply. Links to Google Maps, Google reviews, Facebook and our client portal open those services only when you click them; each has its own privacy policy. We do not use Google Analytics, advertising trackers or visitor cookies."

These sections contain tax, accounting, legal or business claims. They are drafts. A qualified person at the firm (and an attorney for legal pages, if needed) must check each one. After approval, add `"reviewed": true` to that section in its page file. The live build will not run until all are reviewed.

| # | Page | Section | Heading | What to check | Reviewer | Date | Approved? |
|---|---|---|---|---|---|---|---|
| 1 | about | split | Who we are | Advisory service claims — confirm | The owner, 2026-12-16: the firm's review of the whole site is complete, every text stays as it is | 2026-12-16 | ☑ |
| 2 | contact | states | Areas we serve | Out-of-state service statement — confirm wording | The firm, in writing (Q40) | 2026-12-13 | ☑ |
| 3 | disclaimer | prose |  | LEGAL TEXT — draft only. Must be reviewed by the firm (and an attorney if needed) before publishing. | The firm, in writing (Q42) | 2026-12-13 | ☑ |
| 4 | index | text | Accounting and tax services you can trust | Service claims — confirm all listed services are offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 5 | index | split | Counting is our passion | Financial-planning claims (coordination with investment/legal/insurance advisors) — confirm the firm offers this | The firm, in writing (Q32) | 2026-12-13 | ☑ |
| 6 | index | steps | How it works | Process — confirm this matches how the firm works (portal, e-sign) | The owner, 2026-12-16: the firm's review of the whole site is complete, every text stays as it is | 2026-12-16 | ☑ |
| 7 | index | features | Why choose us | Marketing claims — confirm each statement is accurate | The firm, in writing (Q35) | 2026-12-13 | ☑ |
| 8 | index | states | Serving clients across the U.S. | Out-of-state service statement — confirm wording is appropriate for licensing | The firm, in writing (Q40) | 2026-12-13 | ☑ |
| 9 | index | faq | Frequently asked questions | FAQ answers — confirm accuracy | The owner, 2026-12-16: the firm's review of the whole site is complete, every text stays as it is (the fees answer is the firm's since D18) | 2026-12-16 | ☑ |
| 10 | privacy | prose |  | LEGAL TEXT — draft only. Must be reviewed by the firm (and an attorney if needed) before publishing. | Approved 2026-12-13 (Q42); open again on 2026-12-15 for the "Third-party services" paragraph (D40); The owner, 2026-12-16: the firm's review of the whole site is complete, every text stays as it is, the paragraph included | 2026-12-16 | ☑ |
| 11 | services | text | One firm for your accounting and tax needs | Tax claims — confirm wording | The owner, 2026-12-16: the firm's review of the whole site is complete, every text stays as it is (the wording of D46 included) | 2026-12-16 | ☑ |
| 12 | services/accounting-bookkeeping | checklist | What's included | Service list — confirm each item is offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 13 | services/accounting-bookkeeping | faq | Questions | Tax/accounting answers — CPA must review | The firm, in writing (Q41) | 2026-12-13 | ☑ |
| 14 | services/business-formation-consulting | checklist | What's included | Service list — confirm each item is offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 15 | services/business-formation-consulting | faq | Questions | Tax/accounting answers — CPA must review | The firm, in writing (Q41) | 2026-12-13 | ☑ |
| 16 | services/irs-representation | checklist | What's included | Service list — confirm each item is offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 17 | services/irs-representation | faq | Questions | Tax/accounting answers — CPA must review | The firm, in writing (Q41) | 2026-12-13 | ☑ |
| 18 | services/payroll | checklist | What's included | Service list — confirm each item is offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 19 | services/payroll | faq | Questions | Tax/accounting answers — CPA must review | The firm, in writing (Q41) | 2026-12-13 | ☑ |
| 20 | services/tax | checklist | What's included | Service list — confirm each item is offered | The firm, in writing (Q31) | 2026-12-13 | ☑ |
| 21 | services/tax | faq | Questions | Tax/accounting answers — CPA must review | The firm, in writing (Q41); the extension answer added 2026-12-15 (D23) is for the firm to check | 2026-12-13 | ☑ |

Also check before publishing:

- Any statement about serving clients in other states (licensing/practice rules).
- Privacy Policy and Disclaimer (draft templates — legal review).
- That every listed service is actually offered, and prices/fees text is accurate.
- That no statement could be read as a guarantee of a tax outcome.