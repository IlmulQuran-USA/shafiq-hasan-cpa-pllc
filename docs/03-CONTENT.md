# 03 · Content rules and the launch gate

All text and business facts live in `content/`. Components only render it. These rules are ported from the handoff package's builder (`src/build.py` in the original package), so the Next.js site behaves the same way.

## Files

- `content/site.json` — business details, links, form settings and `forms.labels` (the field labels, options, consent line and buttons of the lead forms), menu, footer, CTA band, industries list, and `ui`: the labels of the shared layout (skip link, menu, search, mobile bar, footer headings, copyright line and similar).
- An `icon_grid` section's `only` list must use the exact industry names from `site.json` → `industries`; an unknown name fails the content gate in both modes.
- `content/pages/*.json` and `content/pages/services/*.json` — one file per page: `title`, `description`, `sections[]`, plus optional `noindex` and `no_cta`.

Load them through one typed loader in `src/lib/content/` with Zod schemas. A file that does not match its schema fails the build.

Three keys in `site.json` belong to the old static builder and are not used: `forms.form_action`, `forms.thank_you_page`, `site.default_og_image`. Leave them in place.

## Markers

| Marker | Meaning |
|---|---|
| `{{business.phone}}` | Variable. Replaced with the value at that path in `site.json`. Resolve repeatedly (a value may contain another variable), at most 5 levels |
| `{{TODO: what is needed}}` | Missing information. Pattern: `\{\{\s*TODO\s*:\s*(.*?)\s*\}\}` |
| `"NONE"` | The firm does not have this (`links.linkedin`, `business.whatsapp_number`). Render nothing |
| `"review": "why"` on a section | The section holds tax, accounting, legal or business claims and needs the firm's written approval |
| `"reviewed": true` on a section | The firm approved it. **Only the firm's approval allows this line. Never add it yourself** |
| `"hide_if_todo": true` on a section | Hide the whole section in production while anything in it is still a TODO (Reviews, Team, Industry highlights; none of them is on a page since 2026-12-13) |
| `"optional": true` on an item | Hide that one item in production while it is a TODO (items of `stats` and `features`) |
| `"image": { "file", "alt", "ref", "required" }` | Photo slot. `file` is relative to `public/images/` (for example `photos/shafiq-hasan-cpa.jpg`). `ref` points to the photo list in `docs/handoff/05-Images-and-Licensing.md` |

## Two modes

The mode comes from the environment variable `CONTENT_MODE`: `preview` (default) or `production`.

| | `preview` | `production` |
|---|---|---|
| TODO in visible text | Shown in yellow as `[what is needed]` | Build fails |
| TODO in a link or attribute | Empty link | Build fails |
| TODO in `title` / `description` | Stripped | Stripped |
| Section with `hide_if_todo` and a TODO | Shown, with a note "hidden on the live site until the yellow items are filled" | Not rendered, not a failure |
| Item with `optional` and a TODO | Shown in yellow | Not rendered, not a failure |
| Section with `review` and no `reviewed: true` | Shown, with a blue note "Needs review before publishing: …" | Build fails |
| Image file missing, `required: true` | Yellow placeholder naming the file | Build fails |
| Image file missing, not required | Neutral illustration placeholder (a plain person outline for a team photo) | Not rendered: the section drops its image column (owner decision F1, 2026-12-08) |
| Social link `NONE` | Nothing | Nothing |
| Search engines | `noindex` on every page, `robots.txt` disallows everything, `sitemap.xml` empty | Indexing allowed (except pages marked `noindex`), `robots.txt` names the sitemap, `sitemap.xml` lists every indexable page |
| Preview bar at the top of the page | Shown | None |

`CONTENT_MODE=production` is set in Vercel's Production environment **only on launch day**. Until then every deployment is a preview, so an unfinished site can never be indexed or mistaken for the live one.

## The gate: `scripts/check-content.ts`

- `npm run content:check` — prints three lists (missing information by page, sections awaiting review, photos not added) and writes them to `docs/generated/`. Exit code 0 in preview mode.
- With `CONTENT_MODE=production` the same script exits with code 1 if any of these remain: a rendered TODO, an unreviewed `review` section that is rendered, a missing `required` image, a TODO in `site.domain` or `forms.notify_email`.
- `npm run build` runs the gate first (`prebuild`), and so does `npm run dev` (`predev`). CI runs it on every pull request.
- The gate also writes `src/lib/content/generated/images.json`, the list of files in `public/images/`. Pages read it through a static import to know which photos exist, so no page reads the file system while rendering. Commit it with new photos.
- Code: schemas `src/lib/content/schema.ts`, rules `src/lib/content/rules.ts` (the shared module), gate logic `src/lib/content/audit.ts`, page loader `src/lib/content/index.ts`.
- The gate and the page renderer must use the same resolve / hide rules, from one shared module in `src/lib/content/`, so they cannot disagree.
- Never add a "force" switch.

## State of the content (2026-12-15, after the firm's second answers)

- `site.json`: 2 values still TODO, neither blocks launch: `links.google_profile` (schema only; the firm sent the link on 2026-12-14, D30, but it waits for a decision: `docs/10-OPEN-ITEMS.md` → "Waiting on a link or account") and `links.map_embed_url` (optional: while it is a TODO the Contact page map is left out in both modes). `business.license_line`, `links.booking_url`, `links.instagram` and `links.linkedin` are `"NONE"`.
- Page files: 1 TODO marker, and it blocks launch: the Privacy Policy's "Third-party services" sentence (the developer writes it, D40; the CPA approves it, D38).
- 4 sections await the firm's review (Home "How it works" and "Frequently asked questions", About "Who we are", the Services intro); 17 are approved (`docs/handoff/04-Content-Review-Checklist.md`).
- No required photo: the photo of Shafiq Hasan is optional since the firm's answer Q7. 11 optional photos are not added yet (`docs/generated/IMAGE-REPORT.md`).
- The content gate in production mode: 5 items block launch (it was 46 before the answers).

Full list of what the firm must still provide: `10-OPEN-ITEMS.md`.

## Editing content

- Change text only in `content/`. Keep the quotes around values; validate the JSON after editing.
- A new fact needs a source (the owner, a file from the firm). Record it in `01-PROJECT.md`.
- Photos go in `public/images/photos/` with the exact file names from the content files: JPG or WebP, at most 2000px wide (hero 2400×1200), under 300 KB. Licensing rules: `docs/handoff/05-Images-and-Licensing.md`.
