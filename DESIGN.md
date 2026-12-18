# DESIGN.md — Shafiq Hasan CPA P.L.L.C.

> **Brand source (owner, 2026-12-07):** the firm's new logo, its four brand colors, its color-usage rule and its CSS variables. Originals are in `docs/brand-source/`. This replaces the red brand (`#910508`) of the handoff package; wherever `docs/handoff/` shows red, this file wins.
> **Unchanged from the handoff package and the firm's design brief:** fonts, sizes, spacing, layout, breakpoints, wireframes.
> All values live once as theme tokens in `src/app/globals.css`. Components use the tokens, never raw values.

## 1. Brand in one line

Mostly white, some blue, very little orange. Calm, clear and trustworthy: a CPA firm, not a startup.

## 2. Logo

| File | Use |
|---|---|
| `public/images/brand/shafiq-hasan-cpa-logo-v2.png` (1009×256, transparent) | The colour logo everywhere: the header and the admin (menu, phone top bar, sign-in screens). Full logo: mark + "SHAFIQ HASAN CPA P.L.L.C." The firm's file with only its 6px empty transparent margin trimmed, every other pixel unchanged (owner, 2026-12-17), so the logo you see is as tall as its box. New name, because images are cached for 31 days |
| `public/images/brand/shafiq-hasan-cpa-logo.png` (1021×268, transparent) | The firm's file, untrimmed. No code uses it since 2026-12-18 (the admin took the trimmed file); it stays in place because images are cached for 31 days, and deleting it is a separate decision |
| `public/images/brand/shafiq-hasan-cpa-logo-white-v2.png` (341×88, transparent) | The firm's logo for dark backgrounds (footer). The firm's own file of 2026-12-14 with only its empty transparent margin trimmed; the firm keeps the original. It replaced `…-logo-white.png` under a new name, because images are cached for 31 days |
| `public/images/brand/shafiq-hasan-cpa-mark.png` (264×264, transparent) | The mark alone, where the full logo does not fit |
| `src/app/icon.png`, `src/app/apple-icon.png` | Browser tab icon and phone home-screen icon (Next.js reads them automatically) |
| `src/app/opengraph-image.png` (1200×630) | Image shown when a link to the site is shared |

Rules:

- Show the logo through `next/image`, 48px tall in the header (40px on phones), width automatic. The header uses the trimmed file (1009×256, `…-logo-v2.png`), so the visible logo is the full 48px, as tall as the Free Consultation button. `alt` = `business.name`. It links to `/`.
- **The colour logo only on white or `--bg-secondary`.** Its dark blue lettering disappears on `--bg-dark` and on `--color-primary`.
- **On `--bg-dark` (the footer) use the white logo:** through `next/image`, the same height as the header logo (48px tall, 40px on phones), width from its shape (341 : 88), `loading="lazy"`, `alt` = `business.name`, linking to `/`. Its box is reserved in CSS (`.footer-logo img`), so it never shifts the page. On `--color-primary` (the CTA band) neither logo is used: write the firm name as white text if it is needed there.
- **One logo size on every screen** (owner, 2026-12-18): the header's, 48px tall from 761px and 40px on phones, in the header, the footer, the admin menu, the admin's phone top bar and the sign-in screens.
- **In the admin** (on white and `--bg-secondary`): the trimmed colour logo (`…-logo-v2.png`) at that size, in the side menu, the phone top bar and the sign-in card, from one component (`src/components/admin/logo.tsx`). It is a plain `<img>` with the image optimizer's props, because the admin's nonce CSP refuses the inline style `next/image` adds. Its box is reserved by its width and height and by `.adm-logo img`. In the icons-only menu (761–1080px) only the mark shows: the file's first 257 of 1009 columns, a 48px square at 48px tall.
- **Every logo links to the home page.** The public header and footer link to `/` in the same tab. Every admin logo (menu, phone top bar, sign-in screens) links to the public home page `/` in a new tab (`target="_blank"`, `rel="noopener noreferrer"`, a plain link with no prefetch); its accessible name says where it goes and that a new tab opens (`header.site_home` in `content/admin.json`). The Dashboard is the menu's first item.
- Keep clear space around it of at least half the height of the mark. Never stretch, recolor, rotate, crop, or add a shadow or outline.
- Do not redraw the logo as SVG or CSS. Use the files.

## 3. Colors

### Brand colors (from the firm)

| Token | Value | Share of a page | Use |
|---|---|---|---|
| `--color-primary` | `#005CA1` | about 15% | Top bar, links, outline buttons, icons, card titles, eyebrow labels, active menu item, stats band |
| `--color-secondary` | `#0076BE` | about 7% | Hover state of links and blue elements, secondary icons |
| `--color-tertiary` | `#019DD6` | about 3% | Decoration only: accent lines, large icons, illustration |
| `--color-accent` | `#FF7E27` | about 5% | The main call-to-action button, a few key highlights |

### Backgrounds, text, lines (from the firm)

| Token | Value | Use |
|---|---|---|
| `--bg-primary` | `#FFFFFF` | Page and card background |
| `--bg-secondary` | `#F3F8FC` | Alternate sections, hero and banner background, icon tiles, quote and pricing boxes |
| `--bg-dark` | `#102A43` | CTA band and footer |
| `--text-heading` | `#102A43` | Headings |
| `--text-body` | `#334155` | Paragraphs |
| `--text-muted` | `#64748B` | Secondary text, on white only |
| `--text-inverse` | `#FFFFFF` | Text on `--bg-dark` and `--color-primary` |
| `--border-color` | `#DCE7EF` | Card borders and dividers (decorative) |
| `--cta-background` | `#FF7E27` | Primary button background (same as `--color-accent`) |
| `--cta-text` | `#102A43` | Primary button text |
| `--link-color` | `#005CA1` | Links |
| `--hover-color` | `#0076BE` | Link hover |

Neutral backgrounds (`--bg-primary`, `--bg-secondary`) make up about 70% of every page.

### State tokens (added for states the firm's palette does not cover)

Each one was chosen to pass WCAG AA with the colors above. They are not brand colors; use them only for the purpose listed.

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--cta-hover` | `#F0700F` | Primary button hover | 4.9:1 with `--cta-text` |
| `--field-border` | `#64748B` | Border of inputs, selects, checkboxes | 4.8:1 on white |
| `--error` | `#B42318` | Error text, invalid field border, required `*` | 6.6:1 on white |
| `--text-inverse-muted` | `#CBD5E1` | Secondary text on `--bg-dark` | 9.9:1 |
| `--inverse-hover` | `rgba(255, 255, 255, 0.12)` | Hover fill of outline buttons on dark bands | |
| `--focus` | `#005CA1` | Focus ring on light backgrounds: 3px solid, 2px offset | 6.9:1 on white |
| `--focus-inverse` | `#FFFFFF` | Focus ring on `--bg-dark` and `--color-primary` | |

### Contrast rules (measured, WCAG 2.1)

| Pair | Ratio | Rule |
|---|---|---|
| `#102A43` on `#FF7E27` | 5.8:1 | Text on orange is always `--cta-text` |
| `#FFFFFF` on `#FF7E27` | 2.5:1 | **Never white text on orange** |
| `#FF7E27` on `#FFFFFF` | 2.5:1 | **Never orange text or thin orange icons on a light background** |
| `#019DD6` on `#FFFFFF` | 3.1:1 | Tertiary blue is never used for text; icons 24px or larger only |
| `#0076BE` on `#FFFFFF` | 4.8:1 | Fine for links and text |
| `#005CA1` on `#FFFFFF` | 6.9:1 | Fine everywhere |
| `#FFFFFF` on `#005CA1` | 6.9:1 | Fine (top bar, stats band) |
| `#64748B` on `#F3F8FC` | 4.45:1 | Just under AA: on `--bg-secondary` use `--text-body` for small text, not `--text-muted` |
| `#DCE7EF` on `#FFFFFF` | 1.3:1 | Decorative borders only; never the only boundary of a form field |

No gradients on text. No other colors, except the two preview markers in section 7 and the admin's chart colors in section 14 (staff only; never on a public page).

## 4. Typography

- **One family:** Plus Jakarta Sans. Headings and menu in Bold (700); paragraphs and forms in Regular (400), with 500 and 600 where the components already use them. Load it through `next/font` (self-hosted by Next.js, no request to Google at runtime), one variable file, `latin` subset, `display: swap`, with a system fallback. No other families or decorative weights (`docs/00-PERFORMANCE.md`).
- Body 17px (16px on phones), line height 1.65, color `--text-body`.
- Line length: body paragraphs stop at `39em`, hero and banner lines at `33.5em`. That keeps the line lengths of before the font change: at most about 84 and 72 characters. Widths for text are set in `em`, never `ch`: this font's "0" is wide (0.73em against 0.46em for an average letter), so `ch` would make lines too long.
- H1 `clamp(30px, 4.2vw, 48px)`. H2 `clamp(25px, 3vw, 34px)`. H3 19px. Heading line height 1.2, color `--text-heading`. Card titles (H3) may use `--color-primary`.
- Small text 14px. Do not use tiny grey text for anything a visitor must read.
- Menu text: UPPERCASE, 15px, `--text-heading`; `--color-primary` when active or hovered.
- Section label ("eyebrow"): small UPPERCASE `--color-primary` text (14px, 700), letter spacing 1.5px, above the heading. No line or dash before it (owner, 2026-12-18).
- Links inside paragraphs are `--link-color` and underlined, so they do not rely on color alone. (The staff admin has its own rule: section 14, Links.)

## 5. Layout and spacing

- Max content width 1200px, side padding 24px. Narrow text column 820px.
- Section spacing 80px top and bottom (54px on phones).
- Breakpoints: tablet ≤ 1080px (menu becomes a button), phone ≤ 760px (single column, bottom contact bar).
- Top bar 36px tall, desktop only. Header 80px tall from the tablet breakpoint, 64px on phones (inner height; a 1px border under it); the logo and the Free Consultation button are the same height (48px), with equal space above and below (owner, 2026-12-17). Sticky, light shadow when scrolled.
- Sections alternate `--bg-primary` and `--bg-secondary`. Dark and blue bands are the exception, not the rhythm: at most the top bar, one stats band, the CTA band and the footer on a page.

## 6. Radius and shadow

| Token | Value | Use |
|---|---|---|
| `--radius-button` | 6px | Buttons |
| `--radius` | 8px | Inputs, small boxes, icon tiles |
| `--radius-card` | 12px | Cards |
| `--shadow` | `0 1px 2px rgba(16,42,67,.05), 0 4px 14px rgba(16,42,67,.06)` | Cards, sticky header |

## 7. Components

**Buttons** — min height 48px, padding 13px 22px, 15px bold UPPERCASE, letter spacing .3px, 2px border. One primary button per section.

| Variant | Look | Hover |
|---|---|---|
| Primary (the call to action) | `--cta-background`, text `--cta-text` | `--cta-hover` |
| Outline | white, border and text `--color-primary` | background `--bg-secondary` |
| Outline-light (on `--bg-dark` and `--color-primary`) | transparent, border and text white | `--inverse-hover` |
| Text link ("Learn more →") | `--link-color`, no box | `--hover-color`, underline |

Disabled: 50% opacity, no hover. Loading: spinner in the text color, text stays.

**Other parts**

- **Top bar (desktop):** `--color-primary`, white text. Phone and email on the left; real social links, Client Login and Admin Login (same style as Client Login, 2026-12-16) on the right. No orange here.
- **Header:** white. Logo left, menu right, search icon, then the Free Consultation button (Primary).
- **Hero and banners:** `--bg-secondary`. Eyebrow, H1 in `--text-heading`, text in `--text-body`, Primary button + Outline button. Do not color part of a heading unless the content file marks it.
- **Cards:** white, 12px corners, 1px `--border-color`, `--shadow`; hover as in section 9. Icon tile 44×44, 8px corners, `--bg-secondary` with a `--color-primary` icon. Title in `--color-primary`.
- **Stats band:** `--color-primary`, white numbers and labels.
- **Steps:** number in a `--color-primary` circle with white text.
- **Quote and pricing boxes:** `--bg-secondary` with a 4px left line in `--color-tertiary`.
- **FAQ:** `<details>`; question in `--text-heading`, chevron in `--color-primary`.
- **Industry tiles:** icons in `--color-primary` and `--color-secondary`, alternating by group. No other hues. On phones, a grouped list (Industries page) shows each group's icon once, beside its heading, and the industries as compact two-column rows of names (owner decision F9, 2026-12-08).
- **Values (About, four-column features):** on phones a compact list, the icon tile beside the title and line, instead of four full-width cards (owner decision F8, 2026-12-08).
- **Profile (About, "Meet Shafiq Hasan"):** tablets and desktops: the 4:5 photo (12px corners, `--radius-card`) beside the heading, title, bio, facts, credentials and quote (5 and 7 of 12 columns from 1081px; stacked, photo up to 400px, on tablets). Phones: the same photo as a 104px square (`--profile-thumb`) with 8px corners (`--radius`, a small box) beside the heading and title, cut from the upper middle of the photo where the face is; the bio, facts, credentials and quote follow full width. The small photo keeps his face on the first screen and leaves text as the largest paint, inside the speed budget (owner decision, 2026-12-10; `docs/00-PERFORMANCE.md` §3). While the photo is missing (preview only) the yellow marker keeps its full-size box.
- **Pictures beside text (owner, 2026-12-18):** from 1081px a photo beside text (hero, service banners, split sections, highlights, the profile) is as tall as the text column, its top and bottom edges in line with the text's. It fills its box (`object-fit: cover`), cut and never stretched, with a focus point per file that keeps the faces and the work in the frame (`FOCUS` in `src/components/sections/section-image.tsx`; centred when not listed). It is never drawn taller than 600px, the height at which the 1600×1200 files stay sharp at 2x: beside a taller text it stays 600px, centred on the text (top-aligned in the profile). A short text never squashes it: the row is at least the photo's own shape. Tablets and phones keep the photo's shape at full width, as before; placeholders keep their shape everywhere. The contact photo beside the form keeps its shape and follows the scroll (the form is about 1,000px tall, beyond what its file allows). `sizes` follow the drawn width (`docs/00-PERFORMANCE.md` §3).
- **CTA band:** `--bg-dark`, white heading, `--text-inverse-muted` text, Primary button + Outline-light button. Not on pages with `no_cta`.
- **Footer:** `--bg-dark`, white headings, `--text-inverse-muted` text, white links (underline on hover), the white logo (§2) at the top of the first column, 4 columns, stacked on phones.
- **Mobile bottom bar (phones, always visible):** white with a top border. Call · Email in `--color-primary`; Free Consult as the Primary button.
- **Code field (the admin's 6-digit code; `CodeField` in `src/components/admin/code-field.tsx`):** six boxes in one row, three, a small gap, three, as wide as the button under it. Each box is `--field-h` tall, 1px `--field-border`, `--radius-field`, white. Each digit sits in its own box, in the heading font, bold. While the field has focus, the box where the next digit goes has a 2px `--color-primary` edge and a caret bar. An error turns every box's border `--error`, and the message shows under the row as on any field. It is **one real input** (`name="code"`, `autocomplete="one-time-code"`, numeric keyboard, one label, one error), laid over the whole row with its own text and caret transparent. The boxes are drawn on top, `aria-hidden` and letting clicks through. So a phone's code auto-fill, a password manager, a paste ("123 456" too) and a screen reader all meet a normal field. Only digits are kept, six at most. It never submits by itself.
- **Forms:** large fields on white, 1px `--field-border`, 8px corners, visible labels in `--text-heading`, required fields marked `*` in `--error`. An error shows an icon and plain-language text in `--error`, and the field border turns `--error`. Submit is the Primary button with a spinner while sending.
- **Icons:** Lucide only, one consistent line style. No emoji icons.
- **Preview markers (preview mode only, not brand colors):** missing information in yellow (`#ffff00` background, black text); "needs review" note in a dashed blue box (`#e8f0fe` background, `#174ea6` text).

## 8. The idea template

`docs/brand-source/color-idea-template.jpg` is a small mock-up from the owner. It shows how the colors should feel together: blue top bar, white header, light-blue hero, orange main button beside a blue outline button, white cards with thin borders, dark navy band with an orange button.

Take from it: the color placement and the calm, airy mood.
Do not take from it: its wording, its menu, its section list, its chart drawing, or its exact sizes. Text comes only from `content/`, structure from `docs/02-SITE-STRUCTURE.md`, sizes from this file.

## 9. Motion

The site should feel alive and smooth: things respond when touched and arrive gently when scrolled into view. Motion is quiet and quick, in keeping with a CPA firm. It never delays reading, never moves the layout, and never costs speed.

### Tokens

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 150ms | Hover, press, focus, color changes |
| `--dur` | 250ms | Cards, menus, dropdowns, FAQ, page cross-fade |
| `--dur-slow` | 500ms | Scroll reveals |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Things arriving or responding |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Things moving from one place to another |
| `--reveal-distance` | 16px | How far an element rises as it appears |
| `--stagger` | 60ms | Delay between items of a group (at most 6 steps) |

### Where motion is used

| Part | Motion |
|---|---|
| Buttons | Background and border color fade (`--dur-fast`). Hover: rise 1px with a soft shadow. Press: scale to 0.98. Loading: spinner |
| Text links, "Learn more →" | Underline grows from the left; the arrow slides 4px right on hover |
| Menu items | Color fade; a 2px `--color-primary` line grows under the hovered and the active item |
| Cards | Hover: rise 4px, stronger shadow, border turns `--color-primary` (`--dur`). The icon tile scales to 1.05. A card photo zooms to 1.03 inside its frame |
| Header | Its shadow fades in once the page is scrolled |
| Services dropdown | Fades in and drops 4px (`--dur-fast`) |
| Mobile menu, search box | Fade and slide in (`--dur`); the page behind dims |
| FAQ | The answer opens and closes smoothly; the chevron turns 180° |
| Form fields | Border color and focus ring fade in. An error message fades and slides down 4px |
| Sections on scroll | Heading, text and cards fade in and rise `--reveal-distance` as they enter the screen (`--dur-slow`). Cards, steps, features and industry tiles arrive one after another (`--stagger`) |
| Stats band | Numbers fade and rise like any other content. They do not count up |
| Page change | A short cross-fade of the page content (`--dur`); header and footer stay still |

### Rules

1. **CSS first.** Hover, press, focus and reveals are plain CSS. Scroll reveals use CSS scroll-driven animations inside `@supports`; in a browser without them the content is simply visible. Page cross-fade uses React's built-in `<ViewTransition>` (see `node_modules/next/dist/docs/app/guides/view-transitions.md`). **No animation library** (no Motion, GSAP, AOS or similar).
2. **Only `transform` and `opacity` move.** Colors and shadows may fade. Never animate width, height, margin, padding, top or left: that shifts the layout.
3. **Content is visible by default.** Nothing starts hidden and waits for JavaScript to show it. If a script or an animation fails, every word is still on the page.
4. **The first screen does not animate in.** The header, the hero or banner heading and its image appear at once: fading them in would slow the measured loading time (LCP).
5. **Short and once.** Nothing longer than 500ms. Nothing loops, except the loading spinner. A reveal follows the scroll position, so it may play again if the visitor scrolls far back up.
6. **Reduced motion.** Under `prefers-reduced-motion: reduce`, movement and scaling are switched off everywhere; only quick color and opacity fades remain.
7. **Never:** number count-ups, sliders or carousels, parallax, scroll-jacking, auto-playing motion, background video, cursor effects, text typing effects, bouncing or pulsing attention-seekers.
8. The performance budget in `docs/00-PERFORMANCE.md` §4 does not change. If a motion costs score, the motion goes.

## 10. Speed

Design choices must fit the performance budget in `docs/00-PERFORMANCE.md`: no background video, no carousel, no layout that shifts while loading, and motion only as section 9 allows. Every image has fixed dimensions. Hover and sticky effects use CSS, not JavaScript.

## 11. Do / Don't

**Do:** real photos of Shafiq Hasan and the office; short sentences; one main button per section; the same spacing rhythm on every page; plenty of white space; smooth, quiet motion as in section 9.

**Don't:** large orange areas; orange text on light backgrounds; white text on orange; blue text in `--color-tertiary`; the logo on dark or blue backgrounds; any red from the old brand; sliders or carousels; countdown timers; animated "0+" counters; tiny grey text; images copied from other websites; any WhatsApp button, link, icon or contact option (the firm has no WhatsApp, so leave it out wherever a brief or wireframe shows one).

## 12. Accessibility

Skip-to-content link, visible keyboard focus (`--focus` / `--focus-inverse`), a label on every form field, alt text on images (already in the content files), color contrast at WCAG AA using the rules in section 3, reduced-motion support, real `<button>` elements for menus, semantic headings, tap targets at least 44×44px on phones. Never disable browser zoom. Never signal anything by color alone.

## 13. Wireframes

`docs/handoff/design/wireframes/` holds layout drawings of every page (numbers match the sections in `docs/handoff/01-Site-Structure.md`). They show layout, not final styling, and they predate the new brand.

## 14. Admin: dashboard cards and charts

For the staff admin only (`/admin`). These tokens live in `src/app/admin/admin.css` on the admin's root, never in `globals.css`, so no public page carries a byte of them.

### Links (the whole admin, sign-in screens included)

- **No text is underlined at rest.** A text link is `--link-color` with no underline; on hover it turns `--hover-color` and takes an underline (3px below the text), and on keyboard focus it takes the underline as well as the focus ring. The same holds for a button drawn as a link ("Use a different account") and the link-coloured disclosures ("Show as a table", "Filters").
- **A link inside a sentence is bold** (700), so it never relies on color alone. A link on its own (a table name, "View list", "View all leads") is bold too, or is plainly a link by its place.
- **Links drawn as boxes or rows** (a menu item, a range or view button, the current page size, a filter chip, a pager button, a Dashboard row, the logo) keep their own hover (a background or a border) and are never underlined; a Dashboard row's name takes the underline instead.
- **The current sort** on phones is marked by weight and its arrow, not by an underline or color alone: the current one is 700 with an up or down arrow; the others are 400 with a two-way arrow.
- A chart's columns, points and slices are links drawn as shapes; their figures are never underlined.

### Fields, buttons and the menu (the whole admin, sign-in screens included)

- **Fields and buttons are 40px tall** (the public site keeps 48px), so a button beside a field is the field's height; **44px on a touch screen** (`pointer: coarse`). Set once on `.adm` with the site's own tokens (`--field-h`, `--button-h`, `--button-py` 9px, `--button-px` 18px) and the field's padding (`--adm-field-py` 7px, `--adm-field-px` 12px); never field by field. The six code boxes keep 48px (`--adm-otp-h`), and so do the menu's items and the phone's menu button (`--adm-menu-h`). Links drawn as boxes keep the 44px tap height (`--tap-min`).
- **Under the person's name in the menu:** their email (from the verified sign-in token; no extra request), then the role, both small (`--text-small`) and `--text-muted`. From 1081px the name and the email take one line each: the menu is 240px and grows with them up to 340px (`--adm-menu-max`), and the page's content takes the rest; one too long even then ends in "…", its full text in a title and still read by screen readers. The icons-only menu (761–1080px) hides them; in the phone drawer a long address wraps.
- **Table cells sit in the middle of their row** (`vertical-align: middle`), the checkbox, the status pill and a two-line cell alike. On phones, where a row becomes a card, each label sits on the first line of its value (`align-items: baseline`).

### Tags

- **"Before"** (a lead whose address wrote in before): a quiet tag on its own line under the name, and under the company when there is one, starting where the name starts, never beside it; the same place in every row, at 1440 and at 375. `--bg-secondary` background, `--color-primary` text (6.5:1), no outline, 14px, 600, `--radius`, 0 8px padding. On a hovered row (which turns `--bg-secondary`) the tag turns `--bg-primary`, so it keeps its shape. Its title and its screen-reader text say "Contacted us before". It appears only in the Leads list.
- The status pill is rounded and tinted, with a dot; the tag is square-cornered and has no dot, so the two never look alike.

### Status colors

The owner's colors (2026-12-17, Admin v3). There is one color for each lead status, used wherever that status appears: the number tile's accent line, icon tile and sparkline, the dot and tint of a status pill, a donut slice, a stacked segment. **Text never wears a status color**: values, labels and the status's name stay in the text inks.

| Token | Value | Status | On white |
|---|---|---|---|
| `--adm-st-new` | `#257DE0` | New | 4.1:1 |
| `--adm-st-contacted` | `#F2A600` | Contacted | 2.1:1 |
| `--adm-st-booked` | `#008A17` | Booked | 4.5:1 |
| `--adm-st-closed` | `#64748B` | Closed | 4.8:1 |
| `--adm-st-spam` | `#EC4647` | Spam | 3.8:1 |

The dataviz validator (`validate_palette.js`, light mode, in this order) gives these results. Color-vision separation passes, worst ΔE 10.0. The normal-vision floor passes for neighbours, worst ΔE 20.0. Contrast warns for Contacted (2.1:1). The chroma check fails for Closed, which is meant to be grey. With `--pairs all`, the normal-vision floor fails for Closed and New (ΔE 13.6). So a status is **never shown by color alone**: its name is always beside the dot, slice, segment or tile, and every chart has its table.

**The status pill** (it replaced the outlined chip): fully rounded, the status color at 14% under the word (a layer, so no new color value is written), an 8px dot in the color, the word in `--text-heading` (600, 14px). Every pill passes 4.5:1, because the word is always heading ink on a pale tint.

### Category palette (forms, services, how they heard, sources, goals)

The owner's eight colors, in a fixed order. Each option takes the color of its place in the firm's own list (`content/site.json`), never its rank, so a category keeps its color when another one is filtered out or has no leads. A ninth option, "Not given", and an answer that is not in the list all take the grey.

| Order | Token | Value | On white |
|---|---|---|---|
| 1 | `--adm-cat-1` | `#257DE0` | 4.1:1 |
| 2 | `--adm-cat-2` | `#F47230` | 2.9:1 |
| 3 | `--adm-cat-3` | `#00B894` | 2.5:1 |
| 4 | `--adm-cat-4` | `#F2A600` | 2.1:1 |
| 5 | `--adm-cat-5` | `#EE7FAC` | 2.5:1 |
| 6 | `--adm-cat-6` | `#008A17` | 4.5:1 |
| 7 | `--adm-cat-7` | `#6A4CE2` | 5.6:1 |
| 8 | `--adm-cat-8` | `#EC4647` | 3.8:1 |
| Other | `--adm-cat-none` | `#64748B` | 4.8:1 |

The validator (light mode) passes neighbours in this order on every check, with contrast warnings for 2 to 5 (2.0 to 2.9:1 on white). With `--pairs all` it fails color vision for 6 and 2 (ΔE 3.6) and normal vision for 8 and 2 (ΔE 9.4). The owner chose these colors, and they are kept. The relief is that a mark never stands alone: every bar carries its name and value, every donut has a legend with name, count and percent, every stacked chart has a legend, and every chart has "Show as a table". The error red (`--error`) is not a category color.

**Visit sources** use five groups, always in this order and color: Search (1), Social (2), Direct (3), Other sites (4) and Other (grey). **The goals** are Replied in time (1), Booked (the Booked color) and Became clients (7). **The number tiles** are: the four statuses in their colors, All leads (7), Time to first contact (3), Visitors (2) and Leads per 100 visitors (5).

### Blue scale (magnitude: the map, the heat grid, the funnel)

One hue, from light to dark. A heat-grid square with nothing in it is drawn in `--bg-secondary`.

| Step | Token | Value | On white |
|---|---|---|---|
| 1 | `--adm-seq-1` | `#CCE3FD` | 1.3:1 |
| 2 | `--adm-seq-2` | `#9DC8F7` | 1.7:1 |
| 3 | `--adm-seq-3` | `#6AABF1` | 2.4:1 |
| 4 | `--adm-seq-4` | `#338CED` | 3.4:1 |
| 5 | `--adm-seq-5` | `#2370CD` | 4.9:1 |
| 6 | `--adm-seq-6` | `#1757AC` | 7.0:1 |
| 7 | `--adm-seq-7` | `#0E3D7E` | 10.6:1 |
| Funnel start | `--adm-funnel-1` | `#84B9F3` | 2.1:1 |
| Map, no visits | `--adm-map-land` | `#CBD5E1` | 1.5:1 |

With `--ordinal`, the validator passes for monotone lightness, step gaps and a single hue. It fails for the light end: step 1 is 1.3:1 on white. This is relief by design. **The map** never uses steps 1 and 2: a country with visits is step 3 to 7 by the square root of its share of the busiest country (`mapStep`), so even one visit is a clear blue, and the uneven counts (one country often has most visits) still spread over the steps. A country with no visits is `--adm-map-land`, a grey that shows the world plainly on a white card, and every country has a 0.6px `--bg-primary` outline. A key under the map shows the colours (No visits; Fewer to More), and the numbers sit under the map and in its table. **The heat grid** writes each number in its square: heading ink on steps 1 to 3, inverse ink on 5 to 7. It never uses step 4, because neither ink reaches 4.5:1 on it. **The funnel** starts at `#84B9F3`, never lighter, and darkens one step for each stage (3, 4, 5 and 6).

### Tints

Icon tiles, the pill and area fills use the colors at low strength, not new colors. A tile is the color at 12% opacity over `--bg-primary`. A pill is the color at 14%. A stacked area is the full color with a 2px `--bg-primary` edge. Bar, ring and funnel tracks are `--bg-secondary`.

### Cards

- **Card:** `--bg-primary`, 1px `--border-color`, `--radius-card`, `--shadow`, 20px padding (16px on phones).
- **Card head:** the title (Plus Jakarta Sans 700, 16px, `--text-heading`) on the left, a small badge on the right (`--bg-secondary`, `--text-body`, 13px, 600, `--radius`), a 1px `--border-color` rule under it, 16px below.
- **Number card** (compact, about 120px tall at 1440): a 3px accent line across the top in its color, 14px 16px 12px padding, a grid:
  - on the left the icon tile (`--radius`, the tint, the icon in the color). From 1081px it is 56px wide with a 28px icon, and runs from the label's top to the bottom of the card's last line of text; 761–1080px it is a 44px square with a 24px icon at the label's top;
  - beside it the label in small UPPERCASE (13px, 700, letter spacing 0.6px, `--text-body`), level with the tile's top (15px from the card's top, in every card), then the figure (Plus Jakarta Sans 700, 28px, tabular figures) with a 2px sparkline in its color to its right (24px tall, up to 80px wide from 1081px, 96px below; no axis, hidden from screen readers);
  - one helper line and the change against the same number of days before (an arrow, a number and a word, "3 more", "No change"), both 13px.
  - The cards of a row share one height.
  - **Hover and keyboard focus:** all four sides of the border take the card's own color (`--tone`), for every card, linked or not.
  - **A card that counts leads is one link** to its list: the link is out of the grid and covers the card, so a click anywhere opens the list and there is no "View list" line; its name for screen readers stays "View list: {label} in this period". On hover it also lifts to `--shadow-hover`; keyboard focus rings the whole card (2px `--focus`, 2px out).
  - On phones (two a row) the tile is 36px beside the figure (24px) and the sparkline runs under them.
  - With the visit counter off, the two visitor cards say "Counter is off". The Visitors page's four cards use the same look.
- **Numbers** everywhere use tabular figures (`font-variant-numeric: tabular-nums`). **No text is under 12px**, axis labels included (12px, `--text-muted`).

### Charts

- **How they are drawn:** our own SVG, drawn on the server, with attributes and classes only. There is no `style` attribute, no chart library and no script needed to read them. Grid lines are 1px `--border-color`, dashed. The axis line is `--text-muted`. There is **one axis only**, never two scales.
- **Marks:** lines are 2px, markers at least 8px, bar and column ends rounded 4px. Touching fills have a 2px `--bg-primary` gap (stacked segments, stacked areas, donut slices).
- **Legends:** a chart with two or more series has a legend (marker, then the name in `--text-body`). Hovering a legend entry of the stacked area dims the other series (CSS `:has()`, no script).
- **Hover and focus:** both show a tooltip (an SVG `<text>` shown by CSS). Line and area charts show a dashed crosshair at the point in time.
- **Columns** are in the first category color, with whole-number y ticks. Leads over time adds the days before as a grey 2px line with 8px markers, on the same axis. Each column links to its leads.
- **Bars:** an 8px rounded track, the name on the left and the value on the right above it. By service and How they heard list **every option** of the firm's form (`forms.labels.service_options`, `heard_about_options`), then "Not given" when it has leads. First the options with leads, largest first, with the firm's catch-all option ("Other") and "Not given" last; then the options with none, at 0, in the firm's order. A bar at 0 shows its empty track and is not a link. A color stays with its option. A bar above zero is at least 12px long. The table under the chart lists the same rows.
- **Donut:** 160px, a 26px ring, the total in its centre, a legend under it (marker, name, count, percent; 14px, so a name fits one line in a quarter-width card).
- **Rings (Goals):** an 8px ring on `--bg-secondary`, the percent in its centre, the name and "x of y" beside it. "–" when there is nothing to divide by.
- **Funnel:** one 20px bar for each stage, as wide as its number against the first stage. The name, the number and its share of the stage before are written as text. A stage of leads opens its list.
- **Map:** Equal Earth, Natural Earth 1:110m (public domain), without Antarctica. It is shaded in the blue scale by visitors, with no pins and no links. A country with visits is a tab stop, and its tooltip gives its name, visitors and leads. Beside the map are the top eight countries, then "Other", then "Unknown" (always last). Each row has a name, a bar, the visitors and the leads.
- **Heat grid:** a real table of weekdays × eight 3-hour blocks in Central time, each square shaded and numbered.
- **Rows that are links** (a legend entry, a bar, a recent lead): the whole row is one link, but only the name looks like a link (`--link-color`; underlined on hover or keyboard focus). The counts and percents are plain figures.
- Every chart keeps a "Show as a table" disclosure with the same numbers. An empty range, a first day with no visits, and the counter while off each show one plain sentence instead of a chart.

### Layout

- **The head:** the title and the period ("… Central time", "Compared with the {n} days before") on the left. On the right, right-aligned, the viewer's own time in two lines, from the browser: the date and the time with seconds ("Fri, Dec 18, 2026 · 7:19:42 PM"; 14px 700 `--text-heading`, tabular figures) after a small clock icon, then the time zone ("Asia/Dhaka (GMT+6)"; 14px 500 `--text-body`) after a small globe icon. Both icons are our own 16px line icons in `--color-primary`. Under them the range switch, small (32px links, 14px; 44px on a touch screen), its right edge above the number cards' right edge. The time is drawn in the browser only (nothing on the server) and ticks each second: one timer, none while the tab is hidden, only the time's text changes, no live region. Its place is kept so nothing moves when it shows. The lists and charts stay in Central time. On phones the head stacks, left-aligned, with no sideways scroll.
- **At 1440, top to bottom** (twelve columns; numbers, then leads, then visits, then the lists of work):
  1. the head;
  2. eight number cards, four a row;
  3. Leads over time (8 columns) and Goals (4);
  4. Leads by status, By service, How they heard and By form (3 each): donuts for the two parts-of-a-whole with few parts (status, form), bars for the two long lists (service, how they heard);
  5. When leads arrive (8) and Time to first contact (4);
  6. Visits over time (8) and Top pages (4);
  7. Visitors and leads by country (8) and From visit to client (4);
  8. Needs attention, Follow-ups this week and Your numbers (4 each);
  9. Per person (owner only);
  10. Recent leads.
- **The cards of a row share one height** (the tallest sets it). A card's main part takes the spare height and centres or spreads what it holds (a chart, figures, the goals' rings, the funnel's steps), so no large empty area gathers at its foot; a note and "Show as a table" stay last.
- **The Visitors page's range switch** is the Dashboard's (small, 32px links, 14px; 44px on a touch screen), named "7 days", "30 days", "90 days", "12 months". It sits on the right of the date note, its right edge above the number cards' right edge, 20px above them. On phones the note and the switch stack, and the switch spans the cards' width (each button its name plus 8px a side), so the four buttons stay on one line at 375 with no sideways scroll.
- **The Visitors page** uses the same rows: Visits per day (7) beside Where visits come from (5); Visitors and leads by country (7) beside Most viewed pages (5). The counts per day are under the chart's "Show as a table".
- **Under 1100px:** one column. **Phones (375):** number tiles two a row, and nothing scrolls sideways except a table inside its own frame. Recent leads take two lines a lead.

### Settings (admin polish 2)

- The four boxes (My account; the firm's sign-in rule; keeping form requests; note templates) sit in one panel: `--bg-secondary`, 1px `--border-color`, `--radius-card`, 20px padding and gap (on phones 8px padding and a 12px gap, so the boxes keep nearly the screen's width). The boxes stay cards (`--bg-primary`).
- From 1081px: two columns, the boxes of a row one height. Below: one column. The order for the keyboard and screen readers is the order above. Staff, who see only their own account, get it across the panel.
- Inside a box the content takes the box's full width (fields, the sign-in rule's choices, the warning, the templates' text). The six code boxes keep their shape (34rem at most).

### Lists and pages (Admin v3 C)

- **Status pills over the Leads table:** one rounded link per status (and "All") holding the status pill and its count (tabular figures, `--text-body`), 44px tall, 1px `--border-color`, `--bg-primary`. The coloured pill sits 5px from the link's top, bottom and left; 6px from the word to its count. On hover the border is `--color-primary`; the chosen one has a 2px `--color-primary` ring (`aria-current`). The count is the leads that match every other filter.
- **Filters in use:** a line under the search, "Filters in use", then one rounded 44px link per filter ("Status: New" and an × at 16px, 14px 600 `--text-heading`); each one removes its filter. "Clear all" closes the line, a bold link.
- **The table head** of the Leads list stays at the top of the window while the rows scroll, once the table's box is 900px wide or more (the table then never scrolls sideways). Narrower it scrolls with the rows; phones have no head (one card per lead).
- **Pills for a state that is not a lead's status** (Team: role, authenticator, state; Settings: On/Off, Required/Optional): the status pill's shape, never a status color. `--color-primary` for on or in effect, `--error` for a problem (no authenticator, sign-in blocked, Optional), `--text-muted` for off, staff or removed, `--adm-cat-7` for Owner and "Invitation sent". The word stays `--text-heading`.
- **A line's icon tile** (a lead's timeline, My activity, the Audit log): the number tile's icon tile at 32px with an 18px icon, the color at 12%. Category colors and two neutral tones (`--text-muted` for a view, `--color-primary` for the team, sign-in and settings), never a status color, so the color names a kind of action, not a status.
- **Day headings:** a lead's timeline, My activity and the Audit log are grouped by the firm's day (Central time), newest first: "Wednesday, December 16, 2026". In a list it is 14px 700 `--text-heading` over a 1px `--border-color` rule; in a table it is a row (`--bg-secondary`, 700) with `scope="rowgroup"`. A line under it shows only its time; the full date and time are its title.
- **The step line** of one lead: New, Contacted, Booked, Closed in a card. 24px circles joined by a 2px line; a done step is a `--color-primary` circle with a white tick and a primary line after it; the lead's step is a primary dot with a 2px primary ring 2px out and its name at 700; a step to come is a hollow `--border-color` circle. A spam lead shows one sentence instead.
- **Initials circle** (Team): 36px, `--color-primary` at 12% behind the initials (14px 700, `--color-primary`), hidden from screen readers (the name follows it).

### Motion

Columns and bars may grow once when the page loads (`transform` only, `--dur-slow`, `--ease-out`, the 60ms `--stagger` at most six steps). Hover and focus fade within `--dur-fast`. Under `prefers-reduced-motion: reduce` nothing grows or moves (section 9, rule 6).
