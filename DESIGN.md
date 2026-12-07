# DESIGN.md — Shafiq Hasan CPA PLLC

> Sources: `docs/handoff/06-Design-Guide.md`, the firm's design brief `docs/handoff/design-briefs/00_GLOBAL_Header_Menu_Footer_Design.md`, and the handoff stylesheet. Values are copied from them, not invented.
> All values live once as theme tokens in `src/app/globals.css`. Components use the tokens, never raw values.

## 1. Colors

| Token | Value | Use |
|---|---|---|
| `--brand` | `#910508` | Buttons, top bar, icons, highlights, CTA band (the firm's logo color) |
| `--brand-dark` | `#6f0406` | Primary button hover |
| `--brand-tint` | `#f8eded` | Icon backgrounds, quote and pricing boxes, outline button hover |
| `--text` | `#1f2937` | All text |
| `--muted` | `#5b6472` | Secondary text |
| `--line` | `#e3e3e3` | Borders and dividers |
| `--bg-alt` | `#f5f5f4` | Alternate sections |
| `--white` | `#ffffff` | Page and card background |
| `--footer` | `#1f2937` | Footer background (white text, `#d1d5db` for secondary text) |
| `--focus` | `#f2b705` | Keyboard focus ring: 3px solid, 2px offset |

No gradients on text. No other accent colors. Industry tiles may use one icon color per industry group.

## 2. Typography

- **Headings and menu:** Lato Bold (700). **Paragraphs and forms:** Source Sans 3. Load both through `next/font` (self-hosted by Next.js, no request to Google at runtime), `latin` subset, `display: swap`, with a system fallback. No other families or decorative weights (`docs/00-PERFORMANCE.md`).
- Body 17px (16px on phones), line height 1.65.
- H1 `clamp(30px, 4.2vw, 48px)`. H2 `clamp(25px, 3vw, 34px)`. H3 19px. Heading line height 1.2.
- Small text 14px in `--muted`. Do not use tiny grey text for anything a visitor must read.
- Menu text: UPPERCASE, 15px, `--text`; `--brand` when active or hovered.
- Section label ("eyebrow"): small UPPERCASE `--brand` text, letter spacing 1.5px, above the heading.

## 3. Layout and spacing

- Max content width 1200px, side padding 24px. Narrow text column 820px.
- Section spacing 80px top and bottom (54px on phones).
- Breakpoints: tablet ≤ 1080px (menu becomes a button), phone ≤ 760px (single column, bottom contact bar).
- Top bar 36px tall, desktop only. Header 80px tall, sticky, light shadow when scrolled.

## 4. Radius and shadow

| Token | Value | Use |
|---|---|---|
| `--radius-button` | 6px | Buttons |
| `--radius` | 8px | Inputs, small boxes |
| `--radius-card` | 12px | Cards |
| `--shadow` | `0 1px 2px rgba(0,0,0,.05), 0 4px 14px rgba(0,0,0,.06)` | Cards, sticky header |

## 5. Components

- **Buttons:** min height 48px, padding 13px 22px, 15px bold UPPERCASE, letter spacing .3px, 2px border.
  - Primary: `--brand` background, white text; hover `--brand-dark`.
  - Outline: white background, `--brand` border and text; hover `--brand-tint`.
  - Light (on red bands): white background, `--brand` text. Outline-light: white border and text.
  - One primary button per section.
- **Cards:** white, 12px corners, 1px `--line` border, `--shadow`; lift slightly on hover.
- **Icons:** Lucide only, one consistent line style. No emoji icons.
- **Forms:** large fields, visible labels, required fields marked `*`, plain-language error messages, a spinner on the submit button while sending.
- **Top bar (desktop):** phone and email on the left; real social links and Client Login on the right.
- **Mobile bottom bar (phones, always visible):** Call · Email · Free Consult.
- **CTA band:** full-width `--brand` band, white centered text, Light + Outline-light buttons. Not on pages with `no_cta`.
- **Footer:** `--footer` background, 4 columns, stacked on phones.
- **Preview markers (preview mode only):** missing information in yellow (`#ffff00` background, black text); "needs review" note in a dashed blue box (`#e8f0fe` background, `#174ea6` text).

## 6. Speed

Design choices must fit the performance budget in `docs/00-PERFORMANCE.md`: no background video, no heavy animation, no carousel, no layout that shifts while loading. Every image has fixed dimensions. Hover and sticky effects use CSS, not JavaScript.

## 7. Do / Don't

**Do:** real photos of Shafiq Hasan and the office; short sentences; one main button per section; the same spacing rhythm on every page.

**Don't:** sliders or carousels; countdown timers; animated "0+" counters; tiny grey text; images copied from other websites; any WhatsApp button, link, icon or contact option (the firm has no WhatsApp, so leave it out wherever a brief or wireframe shows one).

## 8. Accessibility

Skip-to-content link, visible keyboard focus, a label on every form field, alt text on images (already in the content files), color contrast at WCAG AA, reduced-motion support, real `<button>` elements for menus, semantic headings, tap targets at least 44×44px on phones. Never disable browser zoom.

## 9. Wireframes

`docs/handoff/design/wireframes/` holds layout drawings of every page (numbers match the sections in `docs/handoff/01-Site-Structure.md`). They show layout, not final styling.
