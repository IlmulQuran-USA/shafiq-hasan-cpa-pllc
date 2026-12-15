# 05 · Images, Photos and Licensing

**No photos are included in this package.** The site currently uses simple illustrations drawn in code (original work for this project) and a drawn skyline. Add photos when available: save them in `src/assets/img/photos/` with the file names below and rebuild.

## Licensing rules (important)

- Use only photos the firm **owns** (taken by the firm or a hired photographer with written permission to use them), or **licensed stock** (e.g. Adobe Stock, Shutterstock, or free-licence sites such as Unsplash/Pexels — read each licence).
- **Never copy images from other websites** (including the reference sites and the images in earlier demo/brief files, whose licence is unknown).
- **AI-generated images:** check that the AI tool's terms allow commercial use (e.g. Adobe Firefly is designed for commercial use). Keep a note of which tool/account made each image.
- **Do not use AI images to show Shafiq Hasan, the team, or the real office.** Visitors would assume they are real. Use real photos for these (REAL-01 to REAL-04).
- Get written permission from any person shown in a real photo (clients, staff).

## Generated pictures on the site (record)

Made by the developer on 2026-12-13 from the prompts below, and copied into `public/images/photos/` unchanged (WebP). None of them shows or stands for Shafiq Hasan, the staff or the firm's office; the two slots of his real photo (REAL-01) are left for the photo he sends.

| Slot | File | Prompt | Made by | Date | Tool |
|---|---|---|---|---|---|
| Home – hero | photos/hero-cpa-client-meeting-dallas.webp | AI-01 | the developer | 2026-12-13 | open item: the owner to name it |
| Home – Counting is our passion | photos/client-meeting-financial-plan.webp | AI-03 | the developer | 2026-12-13 | open item: the owner to name it |
| Home – contact form | photos/contact-client-support.webp | AI-18 | the developer | 2026-12-13 | open item: the owner to name it |
| About – Who we are | photos/accounting-desk-documents.webp | AI-11b | the developer | 2026-12-13 | open item: the owner to name it |
| Tax Services – banner | photos/tax-preparation-services.webp | AI-04 | the developer | 2026-12-13 | open item: the owner to name it |
| Accounting & Bookkeeping – banner | photos/accounting-bookkeeping-services.webp | AI-05 | the developer | 2026-12-13 | open item: the owner to name it |
| Payroll Services – banner | photos/payroll-services-small-business.webp | AI-06 | the developer | 2026-12-13 | open item: the owner to name it |
| IRS Representation – banner | photos/irs-representation-help.webp | AI-07 | the developer | 2026-12-13 | open item: the owner to name it |
| Business Formation & Consulting – banner | photos/business-formation-llc.webp | AI-08 | the developer | 2026-12-13 | open item: the owner to name it |

The tool (and account) that made them is not recorded yet: the rule above asks for it, and for its terms to allow commercial use (`docs/10-OPEN-ITEMS.md`).

## Photos the site uses now (file names the builder looks for)

| File (save in src/assets/img/) | Where | Required? | Source |
|---|---|---|---|
| photos/shafiq-hasan-cpa.jpg | About – Meet Shafiq Hasan; Free Consultation – beside "Prefer we call you?" | Recommended (not sent yet, Q7: the pages show no photo slot until it arrives) | REAL-01 real photo |
| photos/hero-cpa-client-meeting-dallas.webp | Home – hero | In place | AI-01 (generated, 2026-12-13) |
| photos/client-meeting-financial-plan.webp | Home – Counting is our passion | In place | AI-03 (generated, 2026-12-13; never named or described as Shafiq Hasan) |
| photos/contact-client-support.webp | Home – contact form | In place | AI-18 (generated, 2026-12-13) |
| photos/accounting-desk-documents.webp | About – Who we are | In place | AI-11b (generated, 2026-12-13; no people) |
| photos/tax-preparation-services.webp | Tax Services – banner | In place | AI-04 (generated, 2026-12-13) |
| photos/accounting-bookkeeping-services.webp | Accounting & Bookkeeping – banner | In place | AI-05 (generated, 2026-12-13) |
| photos/payroll-services-small-business.webp | Payroll Services – banner | In place | AI-06 (generated, 2026-12-13) |
| photos/irs-representation-help.webp | IRS Representation – banner | In place | AI-07 (generated, 2026-12-13) |
| photos/business-formation-llc.webp | Business Formation & Consulting – banner | In place | AI-08 (generated, 2026-12-13) |
| photos/logo.svg (optional) | Header/footer | Optional | REAL-05 official logo file — the header currently shows the name as styled text |

Note: the hero currently uses the drawn skyline even when no photo exists. To use a hero photo, save the file above and rebuild — the builder switches automatically.

Photo specs: JPG or WebP, max 2000 px wide (hero 2400×1200), under 300 KB, sharp, bright, no text in the image. Compress with squoosh.app or similar. Every image already has alt text in the content files.

Prompts AI-04 to AI-08 are used by the banners of the five service pages (generated pictures in place, 2026-12-13). AI-09, AI-10, AI-12 to AI-14, AI-19 and AI-20 are not used by the current pages. AI-10 was the Free Consultation photo; that slot now uses the real photo of Shafiq Hasan (REAL-01), because people in an AI image beside "Prefer we call you?" would be taken for the firm's staff (owner decision, 2026-12-08). They are optional extras, for example if service pages get photos later (the developer would add an image to that page's banner).

To use an official logo image instead of the styled text logo, the developer edits `logo()` in `src/build.py` to output an `<img>`.

## Ready-to-use AI prompts (client support · client engagement · working environment)

Paste a prompt into an AI image tool, generate 3–4 versions, pick the most natural (check hands, faces, and that there is no text), then compress and save with the file name.

**Style ending (already included in each prompt):** Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

**Avoid (negative prompt):** text, letters, logos, watermark, distorted hands, extra fingers, warped faces, cartoon, 3D render, oversaturated colors, cluttered background, grey black-and-white city

### AI-01 — Home – Hero (desktop)
- Theme: Client engagement · Size: 2400×1200 (2:1) · Save as: `photos/hero-cpa-client-meeting-dallas.webp` · Alt text: CPA meeting with small business owners in a Dallas office

> A friendly certified public accountant in a modern Dallas office meeting with a small-business owner couple across a light wooden table, reviewing financial reports on a laptop and paper documents, everyone smiling and engaged; floor-to-ceiling windows behind them show the Dallas skyline in soft focus; the people are placed on the right third of the frame, leaving calm empty space on the left for headline text. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-02 — Home – Hero (mobile)
- Theme: Client engagement · Size: 1080×1350 (4:5) · Save as: `photos/hero-cpa-client-meeting-mobile.jpg` · Alt text: CPA meeting with clients in Dallas

> Same scene as the desktop hero: an accountant and a small-business owner couple reviewing documents and a laptop at a table, Dallas skyline softly visible through the window; vertical composition with the people in the lower half and open space above for text. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-03 — Home – Counting is our passion
- Theme: Client engagement · Size: 1600×1200 (4:3) · Save as: `photos/client-meeting-financial-plan.webp` · Alt text: An accountant explaining a financial plan to a couple
- The accountant must not look like Shafiq Hasan, and the picture is never named or described as him (the section quotes him).

> An accountant explaining a simple financial plan to a middle-aged husband and wife at a round table in a cozy modern office, pointing at a printed chart, the couple nodding and relaxed, coffee cups and a notebook on the table. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-04 — Home card + Tax Services
- Theme: Working environment · Size: 1200×800 (3:2) · Save as: `photos/tax-preparation-services.webp` · Alt text: Tax preparation for individuals and businesses

> Close-up over-the-shoulder view of an accountant's hands organizing tax forms next to a laptop showing tax software and a calculator on a clean white desk, a client's hands visible across the desk, soft window light. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-05 — Home card + Accounting & Bookkeeping
- Theme: Working environment · Size: 1200×800 (3:2) · Save as: `photos/accounting-bookkeeping-services.webp` · Alt text: Accountant reviewing monthly financial reports

> A focused accountant at a tidy desk with two monitors showing charts and spreadsheets, reviewing a printed balance sheet with a pen, plants and shelves in the background of a bright modern accounting office. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-06 — Home card + Payroll
- Theme: Client support · Size: 1200×800 (3:2) · Save as: `photos/payroll-services-small-business.webp` · Alt text: Small business owner reviewing payroll

> A restaurant owner in an apron sitting at a table in her small restaurant before opening, reviewing employee payroll on a tablet with an accountant beside her on a video call shown on a laptop, staff softly blurred in the background. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-07 — Home card + IRS Representation
- Theme: Client support · Size: 1200×800 (3:2) · Save as: `photos/irs-representation-help.webp` · Alt text: Accountant helping a client with an IRS letter

> A calm, reassuring accountant reviewing an official-looking government letter (no readable text) with a slightly worried client at an office desk, the accountant pointing to a section and explaining, the client looking relieved. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-08 — Home card + Business Formation
- Theme: Client engagement · Size: 1200×800 (3:2) · Save as: `photos/business-formation-llc.webp` · Alt text: Entrepreneurs starting a new business with a CPA

> Two young entrepreneurs signing business registration papers with an accountant at a modern meeting table, a laptop open, handshake about to happen, optimistic mood. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-09 — Home card + Business Consulting
- Theme: Client support · Size: 1200×800 (3:2) · Save as: `photos/business-consulting-video-call.jpg` · Alt text: Business consulting by video call

> A business advisor wearing a light headset smiling during a video consultation on a large monitor showing a small-business client, notes and charts on the desk, bright office. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-10 — Not used (the Free Consultation slot uses REAL-01 since 2026-12-08)
- Theme: Client support · Size: 2400×900 (wide banner) · Save as: `photos/client-support-team.jpg` · Alt text: Friendly client support team

> A friendly client-support team member at a modern reception desk answering a phone call with a warm smile while a second colleague helps a walk-in client in the background, welcoming bright office lobby. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-11 — Not used (replaced by AI-11b on 2026-12-13: no people beside "Who we are")
- Theme: Working environment · Size: 1600×1000 · Save as: `photos/accounting-team-working-environment.jpg` · Alt text: Accounting team working together

> A small diverse accounting team collaborating around a shared table in an open, bright modern office, laptops and documents, one person presenting on a screen, natural relaxed teamwork. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-11b — About – Who we are (since 2026-12-13)
- Theme: Working environment · Size: 1600×1200 (4:3) · Save as: `photos/accounting-desk-documents.webp` · Alt text: Financial reports, a calculator and a laptop on a desk
- No people, and nothing that presents it as the firm's own office.

> A tidy accountant's desk seen from slightly above: printed financial reports with simple charts (no readable text), a calculator, a pen and an open laptop, a coffee cup at the edge, soft window light, no people. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-12 — Services – Hero banner
- Theme: Working environment · Size: 2400×800 (3:1) · Save as: `photos/services-banner-meeting-room.jpg` · Alt text: Accounting firm meeting room

> Wide view of a modern meeting room in an accounting firm, glass walls, a small team discussing reports at a long table, city view through the window, calm professional atmosphere. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-13 — About – Hero banner (if no real office photo)
- Theme: Working environment · Size: 2400×800 (3:1) · Save as: `photos/modern-cpa-office-interior.jpg` · Alt text: Modern CPA office interior

> Interior of a modern, welcoming CPA office with a reception area, comfortable chairs, plants, framed certificates on the wall (no readable text), warm lighting, no people or one person working in the background. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-14 — Industries – Hero banner
- Theme: Client engagement · Size: 2400×800 (3:1) · Save as: `photos/industries-convenience-store-owner.jpg` · Alt text: Accountant with a convenience store owner

> A convenience store owner behind the counter of a clean, well-lit store reviewing sales numbers on a tablet together with an accountant, shelves of products softly blurred. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-15 — Not used (the Industry highlights were removed, Q24)
- Theme: Client engagement · Size: 1600×1000 · Save as: `photos/industry-1.jpg` · Alt text: Accounting for gas stations and convenience stores

> A gas station and convenience store owner talking with an accountant inside the store office, laptop and receipts on the desk, fuel pumps visible through the window. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-16 — Not used (Q24)
- Theme: Client support · Size: 1600×1000 · Save as: `photos/industry-2.jpg` · Alt text: Accounting for restaurants

> A restaurant owner and an accountant sitting at a dining table in an empty restaurant in the afternoon, reviewing food-cost reports on a laptop, warm interior lights. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-17 — Not used (Q24)
- Theme: Client engagement · Size: 1600×1000 · Save as: `photos/industry-3.jpg` · Alt text: Accounting for law firms

> An attorney in a law office library meeting with an accountant, reviewing financial statements together, bookshelves in the background, professional and calm. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-18 — Home – Contact form side; Contact page
- Theme: Client support · Size: 1200×1200 (1:1) · Save as: `photos/contact-client-support.webp` · Alt text: Accountant answering client messages

> A smiling accountant at a desk responding to client messages on a laptop and phone, a cup of coffee, bright window light, welcoming atmosphere. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-19 — Free Consultation – Heading
- Theme: Client engagement · Size: 2400×800 (3:1) · Save as: `photos/free-online-consultation.jpg` · Alt text: Free online consultation with a CPA

> A client at home on a sofa having a friendly video consultation with an accountant on a laptop screen, notebook on the coffee table, relaxed. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

### AI-20 — Home – How it works (optional)
- Theme: Client support · Size: 1200×800 (3:2) · Save as: `photos/secure-document-upload.jpg` · Alt text: Client uploading documents securely

> Close-up of a person uploading documents to a secure client portal on a laptop at home (screen shows a generic upload screen, no readable text), phone with a scanned receipt beside it. Photorealistic photograph, natural daylight, bright modern office, warm and trustworthy mood, business-casual clothing, diverse adults, genuine relaxed expressions, shot on a full-frame camera with 35mm lens, shallow depth of field, subtle accents in the brand's blue (#005CA1) and orange (#FF7E27) in the decor, clean composition, high resolution.

## Real photos needed (no AI)

| ID | What | Size |
|---|---|---|
| REAL-01 | Professional headshot of Shafiq Hasan (light background, business clothes) | 1200×1500 |
| REAL-02 | Shafiq Hasan with a client or the team in the office (natural) | 1600×1200 |
| REAL-03 | Office interior and building entrance | 1600×1000 |
| REAL-04 | Headshot of each team member, same style | 800×800 |
| REAL-05 | Official logo files (SVG/PNG, color and white) | — |

Tip: one 1–2 hour photo session covers REAL-01 to REAL-04.