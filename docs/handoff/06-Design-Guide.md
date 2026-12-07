# 06 · Design Guide

All design values are set once at the top of `src/assets/css/style.css` (`:root`). Change them there.

## Colors
| Name | Value | Use |
|---|---|---|
| Brand red | `#910508` | Buttons, top bar, icons, highlights, CTA band (taken from the firm's current logo color) |
| Brand dark | `#6f0406` | Button hover |
| Brand tint | `#f8eded` | Icon backgrounds, quote and pricing boxes |
| Text | `#1f2937` | All text |
| Muted text | `#5b6472` | Secondary text |
| Light background | `#f5f5f4` | Alternate sections |
| Footer | `#1f2937` | Footer background |

## Typography
- **Font:** the device's own system font (San Francisco on Apple, Segoe UI on Windows, Roboto on Android). No external font downloads, so it is fast and has no licensing or third-party dependency. To use a brand font later, self-host it (put font files in `assets/fonts/` and add `@font-face`).
- Sizes: body 17 px (16 px on phones), H1 30–48 px, H2 25–34 px, H3 19 px. Line height 1.65.

## Components
- **Buttons:** red primary ("Free Consultation"), outline secondary ("Call"), 48 px minimum height (easy to tap).
- **Cards:** white, 12 px corners, light border and shadow; lift slightly on hover.
- **Section labels:** small red uppercase text above each heading.
- **Icons:** simple line icons drawn in code (`ICONS` in `src/build.py`) — original, free to edit.
- **Industry tiles:** colored circle icon + name; one color per industry group.
- **Forms:** large fields, clear labels, required fields marked *, plain-language error messages.

## Layout
- Max content width 1200 px; sections have 80 px spacing (54 px on phones).
- Breakpoints: tablet ≤ 1080 px (menu becomes a button), phone ≤ 760 px (single column, bottom contact bar).

## Accessibility basics included
Skip-to-content link, visible keyboard focus, labels on every form field, alt text on images, good color contrast, reduced-motion support, real buttons for menus, semantic headings.

## Wireframes
`docs/design/wireframes/` — layout drawings of every page (numbers match sections in `docs/01-Site-Structure.md`).
