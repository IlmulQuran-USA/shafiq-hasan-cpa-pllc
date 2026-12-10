# 07 · Photo requirements (for the firm)

Written in Phase 7 (2026-12-10) from the finished site. For each photo: the file name, where it appears, its shape, and the size to send. The site makes smaller copies itself (AVIF and WebP, several widths) and sends each visitor the smallest copy that is sharp on their screen, so please send **one large, good file per photo**, not several sizes.

This page replaces the sizes in `05-Images-and-Licensing.md`, which were written before the pages were built. The changes: the Home photo is 4:3 (1600 × 1200), not 2400 × 1200; the five service photos are 4:3, not 3:2; the office photo is 4:3, not 1600 × 1000. The prompts and themes there still fit, and its licensing rules still apply in full: real photos of Shafiq Hasan, the team and the office, never AI images of them, and written permission from anyone shown.

## For every photo

- **Format:** JPG, sRGB colour. Not HEIC, not PNG (a PNG photo is many times heavier).
- **Weight:** under 300 KB. Most phones and cameras save 3–8 MB; shrink it with squoosh.app (MozJPEG, quality about 75–80) or ask the developer to do it.
- **Shape:** exactly the shape in the table. The site shows the whole photo in a box of that shape; a photo of another shape is cut to fit, and the cut may fall through a face or a sign.
- **Size:** at least the size in the table. Bigger is not better: anything over 2000 px wide is reduced anyway.
- **Content:** sharp, bright, no text or logos in the picture, nothing the firm would not want enlarged. Leave some space around faces: on phones the photo is shown full width.
- **File name:** exactly as in the table, all lower case.
- **To replace a photo later**, give the new one a new file name: visitors' browsers keep a photo for up to 31 days.

## The photo of Shafiq Hasan: framing

On tablets and desktops the whole portrait shows (4:5). On phones the site shows a small square cut from it, beside his name: the square is the full width of the photo, taken from just below the top (about the top four-fifths, centred slightly high). So:

- Head and shoulders, face in the **upper middle** of the frame, centred left to right.
- Some space above the head, but not more than about a tenth of the photo's height.
- Nothing important near the bottom edge or the far left and right: the square may leave it out.

## The photos

| File name | Where it appears | Shape | Size to send | Source | Notes |
|---|---|---|---|---|---|
| `shafiq-hasan-cpa.jpg` | About: "Meet Shafiq Hasan, CPA"; Free Consultation: beside "Prefer we call you?" | 4:5, portrait | 1200 × 1500 | REAL-01, real photo | **Required: the live site cannot launch without it.** On phones, About shows it as a small square (104 px) beside the heading, cut from the same file: **his face must sit in the upper middle of the photo**, with some space above the head (see below). On Free Consultation it shows on desktops only |
| `hero-cpa-client-meeting-dallas.jpg` | Home: the first screen, beside the headline | 4:3, landscape | 1600 × 1200 | AI-01 or a real photo | Loaded first on Home. People on the right half work best on desktops |
| `shafiq-hasan-client-meeting.jpg` | Home: "Counting is our passion" | 4:3 | 1600 × 1200 | REAL-02 real photo (best) or AI-03 | |
| `contact-client-support.jpg` | Home: beside the contact form (desktops only) | 3:2 | 1200 × 800 | AI-18 or a real photo | |
| `accounting-team-working-environment.jpg` | About: company overview | 4:3 | 1600 × 1200 | REAL-03, real photo of the office | |
| `team-1.jpg`, `team-2.jpg` … | About: the team | 1:1, square | 1000 × 1000 (at least 800 × 800) | REAL-04, real photos | Same background and framing for everyone |
| `industry-1.jpg`, `industry-2.jpg`, `industry-3.jpg` | Industries: the three highlights | 4:3 | 1600 × 1200 | AI-15, AI-16, AI-17 | |
| `tax-preparation-services.jpg` | Tax Services: top of the page (tablets and desktops only) | 4:3 | 1600 × 1200 | AI-04 | Loaded first on that page; phones do not download it |
| `accounting-bookkeeping-services.jpg` | Accounting & Bookkeeping: top of the page (tablets and desktops) | 4:3 | 1600 × 1200 | AI-05 | Same as above |
| `payroll-services-small-business.jpg` | Payroll Services: top of the page (tablets and desktops) | 4:3 | 1600 × 1200 | AI-06 | Same as above |
| `irs-representation-help.jpg` | IRS Representation: top of the page (tablets and desktops) | 4:3 | 1600 × 1200 | AI-07 | Same as above |
| `business-formation-llc.jpg` | Business Formation & Consulting: top of the page (tablets and desktops) | 4:3 | 1600 × 1200 | AI-08 | Same as above |

Why these sizes: the largest box a photo fills is about 640 px wide (4:3 photos) or 474 px (the portrait). Phones and laptops with sharp screens show two or three screen pixels for each of those, so 1200–1600 px gives a sharp picture everywhere without wasted weight.

## How the site was checked before the photos arrived

The photos' path was tested with stand-in pictures of the same size and weight (made by the test, never on the site): each photo gets the right size and format for the screen; only the photo on the first screen is loaded early; the others load as the visitor scrolls; and nothing moves while they arrive. The speed budget held on Home, About and Tax Services. On About it held only after a layout change for phones: as a full-width picture the portrait was the largest thing on a phone's first screen, and Lighthouse's slow-phone simulation put it at 3.0–3.2 s against a budget of 2.0 s. Since 2026-12-10 phones show it as the small square beside his name (owner decision), and the page is back at about 1.2 s. The same check runs on every change (`photos` job in CI) and runs again with the real photos when they arrive.

## How to send them

Email the files (or a shared folder link) to the developer, with the source of each (taken by the firm, a photographer with written permission, or a licensed stock site with the licence). The developer puts them in `public/images/photos/` and checks every page again.
