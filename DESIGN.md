# DESIGN.md — Shafiq Hasan CPA P.L.L.C.

> **Brand source (owner, 2026-12-07):** the firm's new logo, its four brand colors, its color-usage rule and its CSS variables. Originals are in `docs/brand-source/`. This replaces the red brand (`#910508`) of the handoff package; wherever `docs/handoff/` shows red, this file wins.
> **Unchanged from the handoff package and the firm's design brief:** fonts, sizes, spacing, layout, breakpoints, wireframes.
> All values live once as theme tokens in `src/app/globals.css`. Components use the tokens, never raw values.

## 1. Brand in one line

Mostly white, some blue, very little orange. Calm, clear and trustworthy: a CPA firm, not a startup.

## 2. Logo

| File | Use |
|---|---|
| `public/images/brand/shafiq-hasan-cpa-logo-v2.png` (1009×256, transparent) | Header logo. Full logo: mark + "SHAFIQ HASAN CPA P.L.L.C." The firm's file with only its 6px empty transparent margin trimmed, every other pixel unchanged (owner, 2026-12-17), so the logo you see is as tall as its box. New name, because images are cached for 31 days |
| `public/images/brand/shafiq-hasan-cpa-logo.png` (1021×268, transparent) | The firm's file, untrimmed. Admin logo only (`src/components/admin/logo.tsx`) |
| `public/images/brand/shafiq-hasan-cpa-logo-white-v2.png` (341×88, transparent) | The firm's logo for dark backgrounds (footer). The firm's own file of 2026-12-14 with only its empty transparent margin trimmed; the firm keeps the original. It replaced `…-logo-white.png` under a new name, because images are cached for 31 days |
| `public/images/brand/shafiq-hasan-cpa-mark.png` (264×264, transparent) | The mark alone, where the full logo does not fit |
| `src/app/icon.png`, `src/app/apple-icon.png` | Browser tab icon and phone home-screen icon (Next.js reads them automatically) |
| `src/app/opengraph-image.png` (1200×630) | Image shown when a link to the site is shared |

Rules:

- Show the logo through `next/image`, 48px tall in the header (40px on phones), width automatic. The header uses the trimmed file (1009×256, `…-logo-v2.png`), so the visible logo is the full 48px, as tall as the Free Consultation button. `alt` = `business.name`. It links to `/`.
- **The colour logo only on white or `--bg-secondary`.** Its dark blue lettering disappears on `--bg-dark` and on `--color-primary`.
- **On `--bg-dark` (the footer) use the white logo:** through `next/image`, the same height as the header logo (48px tall, 40px on phones), width from its shape (341 : 88), `loading="lazy"`, `alt` = `business.name`, linking to `/`. Its box is reserved in CSS (`.footer-logo img`), so it never shifts the page. On `--color-primary` (the CTA band) neither logo is used: write the firm name as white text if it is needed there.
- **In the admin** (on white and `--bg-secondary`): the colour logo, 40px tall, in the side menu, the phone top bar and the sign-in card, from one component (`src/components/admin/logo.tsx`). It is a plain `<img>` with the image optimizer's props, because the admin's nonce CSP refuses the inline style `next/image` adds. Its box is reserved by its width and height and by `.adm-logo img`.
- Keep clear space around it of at least half the height of the mark. Never stretch, recolor, rotate, crop, or add a shadow or outline.
- Do not redraw the logo as SVG or CSS. Use the files.

## 3. Colors

### Brand colors (from the firm)

| Token | Value | Share of a page | Use |
|---|---|---|---|
| `--color-primary` | `#005CA1` | about 15% | Top bar, links, outline buttons, icons, card titles, eyebrow labels, active menu item, stats band |
| `--color-secondary` | `#0076BE` | about 7% | Hover state of links and blue elements, secondary icons |
| `--color-tertiary` | `#019DD6` | about 3% | Decoration only: accent lines, large icons, illustration |
| `--color-accent` | `#FF7E27` | about 5% | The main call-to-action button, the short eyebrow dash, a few key highlights |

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

- **Headings and menu:** Lato Bold (700). **Paragraphs and forms:** Source Sans 3. Load both through `next/font` (self-hosted by Next.js, no request to Google at runtime), `latin` subset, `display: swap`, with a system fallback. No other families or decorative weights (`docs/00-PERFORMANCE.md`).
- Body 17px (16px on phones), line height 1.65, color `--text-body`.
- H1 `clamp(30px, 4.2vw, 48px)`. H2 `clamp(25px, 3vw, 34px)`. H3 19px. Heading line height 1.2, color `--text-heading`. Card titles (H3) may use `--color-primary`.
- Small text 14px. Do not use tiny grey text for anything a visitor must read.
- Menu text: UPPERCASE, 15px, `--text-heading`; `--color-primary` when active or hovered.
- Section label ("eyebrow"): a short orange dash (32×4px, 2px corners) followed by small UPPERCASE `--color-primary` text, letter spacing 1.5px, above the heading. The dash is decoration (`aria-hidden`).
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
| Eyebrow dash | Grows from 0 to its full 32px width as its section appears |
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

### Tags

- **"Before"** (a lead whose address wrote in before): a quiet tag on its own line under the name, and under the company when there is one, starting where the name starts, never beside it; the same place in every row, at 1440 and at 375. `--bg-secondary` background, `--color-primary` text (6.5:1), no outline, 14px, 600, `--radius`, 0 8px padding. On a hovered row (which turns `--bg-secondary`) the tag turns `--bg-primary`, so it keeps its shape. Its title and its screen-reader text say "Contacted us before". It appears only in the Leads list.
- The status chip keeps its outline, so the tag never competes with it.

### Status colors

One color per lead status, used everywhere that status appears: the card's accent line and icon tile, the dot in a status row, a bar, the status chip. Started from the chips the admin already had (New blue, Contacted navy, Closed grey, Spam red); Booked moves from a filled blue chip to its own color, the CTA orange darkened until it is readable as text.

| Token | Value | From | On white | On `--bg-secondary` |
|---|---|---|---|---|
| `--adm-st-new` | `#005CA1` | `--color-primary` | 6.9:1 | 6.5:1 |
| `--adm-st-contacted` | `#102A43` | `--text-heading` | 14.6:1 | 13.7:1 |
| `--adm-st-booked` | `#B45309` | `--color-accent`, darkened | 5.0:1 | 4.7:1 |
| `--adm-st-closed` | `#64748B` | `--text-muted` | 4.8:1 | 4.5:1 |
| `--adm-st-spam` | `#B42318` | `--error` | 6.6:1 | 6.2:1 |

Every status color passes 4.5:1 as text, so a chip may use it for its words. Checked with the dataviz palette validator (`validate_palette.js`, light mode) in the order the Status overview lists them: color-vision separation passes (worst neighbours Spam and Closed, ΔE 14.8 for deutan vision), normal-vision floor passes (worst ΔE 18.2), contrast passes. Booked and Spam are not neighbours anywhere and stay close to each other (ΔE 8.6), so a status is **never shown by color alone**: its name is always beside the dot, bar or tile.

### Category palette (forms, services, how they heard)

Six colors in a fixed order, from the brand colors and one violet. The error red (`--error`) is not a category color: it stays for Spam and for errors. Each option takes the color of its place in the firm's own list of options (`content/site.json`), so a category keeps its color when another one is filtered out or has no leads. "Not given", and an answer that is not in the list (an option since removed), take the neutral.

| Order | Token | Value | From | On white |
|---|---|---|---|---|
| 1 | `--adm-cat-1` | `#005CA1` | `--color-primary` | 6.9:1 |
| 2 | `--adm-cat-2` | `#B45309` | `--color-accent`, darkened | 5.0:1 |
| 3 | `--adm-cat-3` | `#019DD6` | `--color-tertiary` | 3.1:1 |
| 4 | `--adm-cat-4` | `#6D28D9` | a violet, new to the admin | 7.1:1 |
| 5 | `--adm-cat-5` | `#0076BE` | `--color-secondary` | 4.8:1 |
| 6 | `--adm-cat-6` | `#102A43` | `--text-heading` | 14.6:1 |
| neutral | `--adm-cat-none` | `#64748B` | `--text-muted` | 4.8:1 |

Each passes 3:1 against white (WCAG 1.4.11, graphics). Bars are sorted by count, so any two colors may sit side by side: the validator (light mode) is run on every pair, not only neighbours in this order. Color-vision separation passes for every pair (worst 4 and 5, ΔE 8.1 for deutan vision; the violet's worst against any other color); contrast passes. The normal-vision floor fails for one pair, 1 and 5 (two blues, ΔE 8.2), which can be neighbours only among services; their names and values are always beside the bars. It flags navy (6) for lightness and chroma: navy is the deliberately dark slot and is never next to blue (1). `--color-tertiary` (3) is never used for text (section 3). A series is never told apart by color alone: every bar carries its name and value, every donut has a legend with name, count and percent, and the two series of a line or area chart differ by marker shape and a legend.

### Tints

Icon tiles and area fills use the same colors at low strength, not new colors: a tile is the color at 12% opacity over `--bg-primary` (a layer under the icon, so no new color value is written); an area under a line is an SVG gradient of the series color from 24% to 2% opacity. Bar tracks are `--bg-secondary`.

### Cards

- **Card:** `--bg-primary`, 1px `--border-color`, `--radius-card`, `--shadow`, 20px padding (16px on phones).
- **Card head:** the title (Lato 700, 16px, `--text-heading`) on the left, a small badge on the right (`--bg-secondary`, `--text-body`, 13px, 600, `--radius`), a 1px `--border-color` rule under it, 16px below.
- **Metric card:** a 3px accent line across the top in its color (a status card in its status color; All leads in `--adm-cat-3`, Time to first contact in `--adm-cat-5`); a 40px icon tile (`--radius`, the tint, the icon in the color) beside the number (Lato 700, 32px, tabular figures); the label above in small UPPERCASE (13px, 700, letter spacing 0.6px, `--text-body`); one helper line (14px, `--text-muted`); the change against last week as an arrow icon and words ("3 more than last week"); "View list" as a link.
- **Numbers** everywhere in tabular figures (`font-variant-numeric: tabular-nums`). **No text under 12px**, axis labels included (12px, `--text-muted`).

### Charts

- Our own SVG, drawn on the server: attributes and classes only, no `style` attribute, no script needed to read them. Grid lines 1px `--border-color`, dashed; the axis line `--text-muted`.
- **Columns** in the first category color (they count leads of every status), with 4px rounded tops and at least a 2px gap; whole-number y ticks; the value appears on hover and on keyboard focus; each column links to its list. The plot fills the height of its card (at least 220px), so Leads over time is as tall as the stack beside it with no empty area under the chart.
- **X-axis labels** never overlap: about seven on a chart, about four on a chart narrower than 480px, the last one always, and a label too close to the last left out.
- **Bars:** an 8px rounded track, the name on the left and the value on the right above it; sorted by count, largest first, with the firm's catch-all option ("Other") and "Not given" always last. A bar above zero is at least 12px long, never a dot.
- **Rows that are links** (a status row, a legend entry, a bar): the whole row is one link, but only the name looks like a link (`--link-color`; underlined when the row is hovered or has keyboard focus); the count and percent are plain figures.
- **Donut:** 26px ring, a 2px white gap between segments, the total in its centre, a legend under it (marker, name, count, percent).
- **Area:** the line 2px, the gradient under it, markers 8px; two series differ by marker shape (circle, square) and the legend; whole-number y ticks from 0, as the columns have.
- Every chart keeps a "Show as a table" disclosure with the same numbers.

### Layout

- At 1440: the metric cards in one row; Leads over time (wide) beside Status overview and Needs attention (stacked); By form, By service and How they heard; Visitors and Visitors to leads, or a slim notice across the row while the visit counter is off; Per person (wide, owner only) beside Time to first contact and Your numbers (stacked), or those two side by side for staff; Recent leads.
- No card is more than a third empty: cards of a row share a height only when their content is close; otherwise each keeps its own.
- Phones (375): one column, metric cards two a row. Recent leads in two lines a lead (name and status; then date and form); Per person as the name, then its three numbers on one line with short labels.

### Motion

Columns and bars may grow once when the page loads (`transform` only, `--dur-slow`, `--ease-out`, the 60ms `--stagger` at most six steps). Hover and focus fade within `--dur-fast`. Under `prefers-reduced-motion: reduce` nothing grows or moves (section 9, rule 6).
