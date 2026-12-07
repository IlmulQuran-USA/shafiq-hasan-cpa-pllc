# Shafiq Hasan CPA PLLC — Website Handoff Package

**Start here.** This folder is the complete website: code, content, design files, own graphics and instructions.
It is plain HTML/CSS/JavaScript, built by a small script that uses only the Python standard library.
There are **no frameworks, no paid themes, no plugins, no accounts, and no dependency on Claude or any developer or platform.**
Any web developer can host, change or move it.

---

## 1. What is provided

| Item | Where | Notes |
|---|---|---|
| Website content (all text and business details) | `content/site.json`, `content/pages/**/*.json` | Edit these to change text. No coding needed. |
| Website code | `src/build.py`, `src/assets/css/style.css`, `src/assets/js/main.js` | Builder, design and small script. |
| Original graphics | `src/assets/img/` (favicon, share image, icons and illustrations are drawn in code) | Made for this project; no third-party images. |
| Contact form handler | `src/static/contact.php` | Plain PHP. Alternatives in the guide. |
| Server settings | `src/static/.htaccess` | HTTPS, old-URL redirects, security headers (Apache). |
| Ready-to-view preview | `dist-preview/` | Open `dist-preview/index.html` in a browser. Yellow = missing information. |
| Page layout drawings (wireframes) | `docs/design/wireframes/` | Original drawings. |
| Site structure and purpose of every page and section | `docs/01-Site-Structure.md` | |
| Deployment, hosting, DNS, SSL, forms, analytics, SEO, security, backup, maintenance | `docs/02-Deployment-and-Maintenance-Guide.md` | For the IT expert. |
| What the firm must still provide | `docs/03-Information-Checklist.md` and `docs/Information_Checklist.xlsx` | Yellow cells to fill in. |
| Content that needs professional review | `docs/04-Content-Review-Checklist.md` | Tax, accounting, legal and business claims. |
| Photos: specs, AI prompts, licensing rules | `docs/05-Images-and-Licensing.md` | |
| Design guide (colors, fonts, components) | `docs/06-Design-Guide.md` | |
| Ownership and licence statement | `OWNERSHIP-AND-LICENSE.md` | |
| Auto-generated reports (refreshed on every build) | `docs/generated/` | Missing items, review items, missing photos. |

## 2. What is NOT included (must be done by the firm / IT expert)

- **Business information** still missing (marked **yellow** on the preview, listed in the Information Checklist).
- **Photos** (no photos are included; see `docs/05`). The site works without them, using simple drawn illustrations, except the photo of Shafiq Hasan on the About page, which is required.
- **Hosting, domain/DNS changes, SSL, email delivery setup, booking tool account, client portal, Google Analytics, Google Search Console, Google Business Profile.** Instructions are in `docs/02`.
- **Professional review** of tax, accounting, legal and marketing text before publishing (`docs/04`).
- **Final testing on the real hosting** (form email delivery, redirects, HTTPS).

## 3. Quick start for the IT expert

```bash
# 1. Look at the preview (no tools needed)
open dist-preview/index.html            # or double-click it

# 2. After filling the missing information in content/*.json:
python3 src/build.py --preview          # rebuild preview, see what is still yellow
python3 src/build.py                    # build the live site into dist/ (stops if anything is missing or unreviewed)

# 3. Upload the CONTENTS of dist/ (including the hidden .htaccess file) to the web root of the hosting.
```

Full steps: `docs/02-Deployment-and-Maintenance-Guide.md`.

## 4. Folder map

```
content/            <- EDIT TEXT HERE (site.json = business details; pages/ = each page)
src/
  build.py          <- builder (Python 3.8+, standard library only)
  assets/css/       <- design (colors and sizes at the top of style.css)
  assets/js/        <- menu, search, form checks
  assets/img/       <- favicon, share image; put photos in img/photos/
  static/           <- contact.php, .htaccess (copied to the site root)
dist-preview/       <- preview build (do not publish: it is marked noindex and shows yellow notes)
dist/               <- live build (created by python3 src/build.py)
docs/               <- all instructions, checklists, design files
```

## 5. Important notes

- **SEO:** the site includes standard SEO basics (titles, descriptions, headings, schema, sitemap, fast loading, mobile design). **No website can guarantee Google rankings**; results depend on many factors outside the site, such as competition, reviews and Google's own decisions.
- **Professional content:** tax, accounting, legal and business statements are drafts and are flagged for review. The live build will not run until each flagged section is marked `"reviewed": true` by the firm.
- **No fake content:** no client reviews, statistics, team members or credentials were invented. Where these are missing, the site shows a yellow placeholder (preview) or hides the section (live).
