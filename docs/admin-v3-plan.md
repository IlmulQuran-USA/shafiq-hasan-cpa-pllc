# Admin v3: plan

Written 2026-12-17 from the owner's brief of that day ("The owner is away for about five hours"), DESIGN.md §14, `docs/admin-v2-plan.md`, the current Dashboard (`src/app/admin/(protected)/page.tsx`, `src/lib/admin/dashboard.ts`, `src/components/admin/charts/`), the visit counter (`src/lib/visits/`, `src/app/v/route.ts`) and the migrations on `main` at `1d3e13d`.

The owner was away while this was built, so the decisions below were taken without him. Each one has its reason, and each is repeated in its pull request. Where this plan and the brief disagree, the brief wins; where the plan changed while building, the change is written here.

Four pull requests, each branched from the one before. The owner merges them in this order, after pushing the migrations:

| PR | Branch | What |
|---|---|---|
| A | `visits-by-country` | The visit counter also counts by country. The counter stays off. One migration. |
| B | `dashboard-v3` | The new Dashboard and Visitors page: colourful, a world map, a funnel, rings. One migration (read function only). |
| C | `admin-plain-english` | The other admin pages: plain English, the same look. One migration (read function only: status counts on the Leads page, section 9). |
| D | `visit-counter-on` | One line: the counter on. Merged last. |

## 1. The two reference pictures

Both files in `C:/Users/nurul/Pictures/dashboard-ref/` are AVIF images with a `.png` name; they were converted to PNG in a scratch folder only to look at them. They are another designer's work: we take ideas, never the artwork, and they are not in the repository.

**ref-1.png, a long sheet of chart styles** (light, pale blue cards). It shows:
- four small ring gauges at 25, 50, 75 and 100% with a big number beside each, and a needle gauge;
- a line chart of two series with a total above it, and four number rows, each with a small sparkline;
- a donut with a big total in the middle and a legend;
- a table with a highlighted row;
- columns, a timeline of years, wavy area charts, line charts with markers, and a weekday-by-hour chart.

We **use**: the rings (as "Goals", three of them), the number with a sparkline (every number tile), the donut with the total in the middle (Leads by status, By form), columns (Leads over time) and the weekday-by-hour idea (as a heat grid, "When leads arrive"). We **change**: the wavy smoothed lines become straight lines between real points (a smoothed curve shows values that do not exist); the pale card on a pale page keeps our white cards with a border, so the panels stay easy to tell apart. We **drop**: the needle gauge (one number dressed as a dial; the rings say the same more plainly), the year timeline (we have no events to show), and the money figures (the site has no money data).

**ref-2.png, a dark dashboard**. It shows a world map with pins and arcs, a marketing funnel, a 3D bar chart, a line chart of revenue, a "sale and order" radial chart, number tiles with an icon, and a 3D sphere.

We **use**: the world map (visitors by country, shaded, not pinned), the funnel (From visit to client), number tiles with an icon, and the feeling of a page full of colour. We **change**: the map is shaded by count in one blue scale instead of pins and arcs (pins hide each other and arcs mean nothing here); the funnel is flat bars, each with its number and its percent of the step before, instead of a 3D cone. We **drop**: the dark theme (the admin stays light, like the site and DESIGN.md), 3D bars and the sphere (3D makes values hard to read), revenue, income and orders (no money data), and the radial "sale and order" chart.

**Not built, by decision:** revenue, income and orders; 3D bars and the sphere; a needle gauge; a dark theme.

## 2. The panels of the Dashboard

All lead counts leave spam out unless the panel is about status. "The range" is the 30, 90 or 365 days chosen at the top; "the period before" is the same number of days just before it. Colours: section 5.

| # | Panel | Purpose | Data | Chart | Colours |
|---|---|---|---|---|---|
| 1 | Head | Title, range switch, "compared with the {n} days before" | the address | links | text colours |
| 2 | Number tiles (8) | New, Contacted, Booked, Closed, All leads, Time to first contact (today's six, numbers and links kept) plus Visitors and Leads per 100 visitors | `admin_dashboard`: `cards`, `first_contact` (as today); `days` and new `before` for the sparklines and the change | icon tile, number, sparkline over the range, change as arrow + number + word | status colours for the four statuses, categories for the rest |
| 3 | Leads over time (wide) | How many leads came in, against the period before | `days` (as today), new `before` (leads a day in the period before) | columns for this period and a 2px line for the period before, on one axis, with a legend | blue columns, grey line |
| 3b | Goals | Three rates with the figure in the middle | new `contacts` (received and first contact of every lead of the range), `by_status`, new `outcomes` | three progress rings | aqua, green, violet |
| 4 | Visitors and leads by country (wide) | Where visitors and leads come from | new `countries` (from `visits_country_daily`, PR A) | world map, Equal Earth, shaded by visitors; top eight rows (name, bar, visitors, leads), "Other", "Unknown" last | blue scale; no visits `--bg-secondary` |
| 4b | From visit to client | Each step and its share of the step before | new `funnel` | five flat bars | blue scale from `#84B9F3` |
| 5 | Visits over time | Where visitors came from, over time | new `sources_days` (visits a day by source), grouped in the app into Search, Social, Direct, Other sites, Other | stacked area, crosshair, legend | categories 1 to 5 |
| 5b | Top pages | Which pages are seen most | new `pages` | horizontal bars | blue |
| 6 | Leads by status | Where the range's leads are now | `by_status` (as today) | donut, total in the middle | status colours |
| 6b | By service, How they heard | Which services and channels bring leads | `by_service`, `by_heard` (as today) | bars | category colour of the option's place in the firm's list |
| 6c | By form | Which form was used | `by_form` (as today) | donut | categories 1 to 3 |
| 7 | When leads arrive | Which weekday and time of day leads come in | new `grid` (weekday × 3-hour block, Central time, the range) | heat grid 7 × 8 | blue scale |
| 7b | Follow-ups this week | What is due in the next seven days | new `follow_ups` (open leads by follow-up day, today and six days on) | seven columns, each a link | yellow |
| 8 | Needs attention, Time to first contact, Your numbers, Per person (owners) | As today, numbers kept | `attention`, `first_contact`, `mine`, `people` + new `status` per person | rows; Per person becomes one stacked bar a person, by status | status colours |
| 9 | Recent leads | The ten newest | `recent` (as today) | table, status pills, the whole row a link | status colours |

Every mark that stands for leads links to its filtered Leads list, as today. Countries, visits and pages are not leads, so they do not link. "Follow-ups this week": the Leads list has no "follow-up on this day" filter, and adding one would change its database function; each day links to the list sorted by follow-up date, soonest first (decision, see 8).

Goals, defined (the database keeps no history of a lead's status, so they are read from where each lead is now):
- **Replied within one business day:** of the range's leads with a first contact entry, the share whose first contact came within 8 office hours (the rule of "Time to first contact").
- **Leads that booked:** of the range's leads, the share now Booked or Closed as a client.
- **Closed leads that became clients:** of the range's Closed leads, the share with the outcome "client".

Funnel, defined: Visitors (people counted over the range) → Leads (not spam) → Contacted (now Contacted, Booked or Closed) → Booked (now Booked, or Closed as a client) → Became a client (Closed as a client). Each step shows its number and its percent of the step before.

Empty states: an empty range, a first day with no visits, and the counter while it is off each get one plain sentence in the panel, never an empty box or a broken chart. While the counter is off, the map, the funnel's first step, Visits over time, Top pages and the Visitors tiles say so.

The **Visitors page** uses the same new charts and the same map.

## 3. Layout

At 1440 (a 12-column grid inside the admin's main column):

```
[ Dashboard                               30 days | 90 days | 12 months ]
[ compared with the 30 days before                                      ]
[ New ][ Contacted ][ Booked ][ Closed ]
[ All leads ][ First contact ][ Visitors ][ Leads per 100 visitors ]
[ Leads over time (8 cols)                  ][ Goals (4): 3 rings    ]
[ Visitors and leads by country: map + top 8 (8) ][ Funnel (4)        ]
[ Visits over time (8)                      ][ Top pages (4)         ]
[ Leads by status (4) ][ By service (4) ][ How they heard (4) ]
[ By form (4) ][ When leads arrive (5) ][ Follow-ups this week (3) ]
[ Needs attention (4) ][ Time to first contact (4) ][ Your numbers (4) ]
[ Per person (owners, 12)                                             ]
[ Recent leads (12)                                                   ]
```

At 375: one column. The number tiles are two a row. The map is full width with the country rows under it. Nothing scrolls sideways; a wide table scrolls inside its own box.

## 4. The migrations

**PR A, `…_visits_by_country.sql`** (expand only, one transaction):
- `private.visit_countries()`: the ISO 3166-1 alpha-2 list (249 codes), written like `private.visit_paths()`, with the same revoke.
- `public.visits_country_daily` (day, country, views, entries, people, leads), with the same row security, policies and grants as `public.visits_daily`.
- `record_visit` gets a sixth parameter, `p_country text default null`: drop the five-parameter function and create the six-parameter one in the same transaction, with the same owner, revokes and grant. Exactly one `record_visit` exists afterwards. Its present behaviour is unchanged line by line; the country row is added beside it.
- `public.record_lead_country(p_token, p_country)`: built like `record_visit`.
- `public.admin_visits` returns one more key, `countries`.

Why it is safe for the live code: the live site calls `record_visit` with five named parameters; the new function has the same five names and a default for the sixth, so the call resolves to it (tested with five and with six). The counter is off on the live site anyway. `admin_visits` only gains a key; the live Visitors page ignores keys it does not know. Nothing is renamed or removed except the five-parameter `record_visit`, which is replaced in the same transaction.

**PR B, `…_dashboard_v3.sql`** (read function only, one transaction): `create or replace public.admin_dashboard` with the same seven parameters and every key it returns today unchanged, plus new keys: `before`, `contacts`, `outcomes`, `countries`, `funnel`, `sources_days`, `pages`, `grid`, `follow_ups`, and `status` inside each person. No table, policy or grant changes. Safe for the live code: same signature and owner, only keys added.

Each migration is rehearsed on PGlite with rows like the live database (`tests/db/`), and on the Supabase image in CI's `database` job (`supabase db push`, the owner's own command). The owner's check SQL with its expected row is in each pull request.

## 5. Colours

Rewritten in DESIGN.md §14 in PR B; the tokens stay in `src/app/admin/admin.css`.

- **Categories**, in this fixed order: `#257DE0` blue, `#F47230` orange, `#00B894` aqua, `#F2A600` yellow, `#EE7FAC` magenta, `#008A17` green, `#6A4CE2` violet, `#EC4647` red. A ninth thing folds into "Other" (`#64748B`). The colour follows the thing (its place in the firm's list in `content/site.json`), never its rank.
- **Lead statuses:** New `#257DE0`, Contacted `#F2A600`, Booked `#008A17`, Closed `#64748B`, Spam `#EC4647`.
- **Magnitude** (map, heat grid, funnel): `#CCE3FD`, `#9DC8F7`, `#6AABF1`, `#338CED`, `#2370CD`, `#1757AC`, `#0E3D7E`; the funnel starts at `#84B9F3`.
- Text never wears a chart colour: a coloured dot or mark carries identity. The status chip becomes a pill: the status colour at about 14% behind, a dot in the colour, the word in `--text-heading`.

The dataviz validator (light mode, white surface), run 2026-12-17:
- Categories, neighbours in this order: every check passes (colour-vision worst ΔE 11.8, yellow and aqua; normal vision worst 20.5). Below 3:1 on white: orange 2.88, aqua 2.54, yellow 2.05, magenta 2.54.
- Categories, every pair (bars are sorted by count, so any two can sit side by side): fails for orange and green (ΔE 3.6, red-blind vision) and red and orange (ΔE 9.4, normal vision). Among the firm's lists, services use 1 to 6 (orange and green both), "how they heard" 1 to 5; red is used by none.
- Statuses, in this order: colour-vision passes (worst ΔE 10.0, Spam and Closed), normal-vision floor passes (worst 20.0, Closed and Booked), as the brief says. The chroma check fails for Closed's grey: on purpose, a closed lead reads as neutral. Every pair: Closed and New are ΔE 13.6 apart.
- The blue scale is one hue, light to dark, with clear steps; its lightest step is 1.31:1 on white.

So, as the brief requires: every mark has its name and number beside it or a legend entry, every chart keeps "Show as a table", country shapes and heat cells have a visible outline, and colour is never the only way to tell two things apart.

## 6. Files, per pull request

**A:** `supabase/migrations/…_visits_by_country.sql`; `src/lib/visits/country.ts` (new), `request.ts`, `record.ts` (gains `recordLeadCountry`, beside `recordVisit`, so the token is still read by one writer); `src/actions/submit-lead.ts`; `tests/db/visits-country.test.ts` (new), `tests/unit/visits/*` (country, route), `tests/unit/forms/submit-lead.test.ts`, `tests/e2e/stubs/supabase-admin.mjs`; `docs/05-DATABASE.md`, `docs/06-SECURITY.md`, `docs/runbooks/visit-counter-on.md`, `docs/firm/third-party-services.md`, `docs/10-OPEN-ITEMS.md`, this plan.

**B:** `supabase/migrations/…_dashboard_v3.sql`; `scripts/world-map.mjs` (new, dev dependencies only) and its output `src/lib/admin/world-map.ts` (server-only data); `src/components/admin/charts/*` (new: map, rings, funnel, heat grid, stacked area, sparkline, combo columns + line, stacked bars; changed: donut, bars, panel); `src/lib/admin/dashboard.ts`; `src/app/admin/(protected)/page.tsx`, `visitors/page.tsx`; `src/app/admin/admin.css`; `content/admin.json`; DESIGN.md §14; tests (unit, db, e2e), the e2e stand-in.

**C:** `content/admin.json` (and the emails' text); `src/app/admin/(protected)/leads/**`, `activity`, `audit`, `team`, `settings`; `src/components/admin/*`; `src/app/admin/admin.css`; tests.

**D:** `content/site.json` (one line).

## 7. Client script

Budget: at most 10 KB gzip added for all charts together.

Plan: no new client script of our own for behaviour. Values on hover and focus, the crosshair, the map's tooltip and dimming the other series when a legend entry is hovered are all CSS (`:hover`, `:focus-visible`, `:has()`), as the current charts do. The tooltip of a country is drawn in the SVG at the country's centre (worked out by the map script), so it needs no positioning script.

The new chart components follow the current rule (`src/components/admin/charts/column-chart.tsx`): a stateless client component, so a streamed part of the page never lands inside an `<svg>` (the admin's CSP refuses React's hidden `<svg style>` for it). Their own code goes into the client bundle; the map's path data does not: the page (a server component) imports it from a server-only module and passes it as props. The cost is in the page's HTML (the SVG, plus the same paths once more in React's data). Both sizes are reported, before and after.

Map data: Natural Earth 1:50m countries (public domain), projected to Equal Earth and simplified in the map's own units by `scripts/world-map.mjs`, so that the map adds under 45 KB gzip to the page (about 32 KB: the paths are in the HTML twice). Source and licence in `docs/04-ARCHITECTURE.md` and the file header. Admin-only.

## 8. Order of work, decisions and risks

**Status (2026-12-17, evening):** A is merged as #39 and B as #40; the owner has pushed both migrations. C is on branch `admin-plain-english` (from `dashboard-v3`, with main merged in), D will branch from C.

**Order:** A (migration, code, tests, docs) → CI green → B (migration, map script, charts, page, Visitors page, docs) → CI green → C (texts, look, per page) → CI green → D.

**Decisions taken without the owner:**
1. **The country is a rough count.** Vercel's page on request headers (https://vercel.com/docs/headers/request-headers, read 2026-12-17) says Vercel sends `x-vercel-ip-country`, "a two-character ISO 3166-1 country code", to each deployment. It says Vercel overwrites `X-Forwarded-For` "to prevent IP spoofing", but it does not say the same of `x-vercel-ip-country`. So the country is treated as a rough count only: anything that is not two capital letters in the ISO list becomes "Unknown".
2. **Codes outside ISO 3166-1** (for example `XK`, Kosovo, which some services use) count as Unknown: the brief asks for the fixed ISO list.
3. **A lead's country is counted only when the lead was stored** (the brief: "after the lead is stored"). A lead that was only emailed (database down) is not counted.
4. **Goals and the funnel read where each lead is now**, because the database keeps no history of a lead's status.
5. **Follow-ups this week** link to the list sorted by follow-up date (no new list filter).
6. **The owner's colours are kept** although every-pair checks fail for two pairs and the Closed grey fails the chroma check; the relief is labels, outlines and tables (section 5).
7. **The map is shaded, not pinned**, and countries and visits do not link (they are not leads).
8. **Antarctica is left off the map** (no visitors; it takes a fifth of the height).
9. **Tooltips and dimming are CSS only**: no script of our own for behaviour.

**Decisions taken in B (2026-12-17):**
10. **The number tiles count the range**, not this week, compared with the same number of days before (`range_cards`). The tiles now agree with the charts under them. "View list" opens the range's leads.
11. **Time to first contact has no sparkline**: there is no daily series behind a median. The tile keeps its number and its change.
12. **The funnel's steps link to the closest list.** Contacted opens Contacted, Booked opens Booked, and Became a client opens Closed. The Leads list has no filter for "past New" or "closed as a client". The note under the funnel says what each step counts.
13. **When leads arrive is a real table**, so it needs no separate "Show as a table". Its squares do not link, because the Leads list has no weekday or hour filter. Each square shows its number. The grid uses six of the blue scale's seven steps: on step 4 neither ink reaches 4.5:1.
14. **Top pages link to the Visitors page**, which has the full pages table. A page view is not a lead.
15. **The Visitors page gains the map and the country rows.** It does not gain the stacked area by source, because `admin_visits` has no sources per day. The Visitors page keeps its own area chart, its tables and its 7-day range.
16. **The pill's tint is a layer** (the color at 14% opacity under the word), not `color-mix()`. The design test allows no color function outside DESIGN.md's tokens.
17. **The visitor charts keep their cards while the counter is off.** Each card then says so in one sentence, and the two visitor tiles say "Counter is off".

**Decisions taken after the review of #40 (2026-12-18).** The reviewer's fixes 1 to 4 are applied as given: the heat grid is a table again, the note is no longer a `<p>` inside a `<p>`, the stacked chart is a size container, and the map's layout follows its card.
18. **The map's scale is the square root, on steps 3 to 7.** A country with visits is step 3 to 7 by the square root of its share of the busiest country (`mapStep`). Visits are very uneven, so on a straight scale nearly every country but the first lands on the faintest step: 3 of 407 looked empty. With the square root, even one visit is a clear blue, and the rest still spread over five steps. Steps 1 and 2 are not used on the map.
19. **A country with no visits is a grey land** (`--adm-map-land`, `#CBD5E1`, new in DESIGN.md §14) with white outlines, so the world reads on the white card. A key under the map shows the colours: No visits; Fewer, five steps, More.
20. **The map fills its card's width; the country rows go under it**, in two columns when the card is 640px or wider (a container query) and in one column below that. The countries row on the Dashboard is no longer stretched to the funnel's height, so no empty area is left under the map.
21. **The map uses Natural Earth 1:50m** (240 shapes, small countries such as Singapore and Malta kept), simplified in the map's own units: about 32 KB gzip in the HTML in all, under the 45 KB budget.
22. **A card that shows only a sentence has no "Show as a table"** (the counter off, a first day, an empty range, no follow-ups). **With the counter off, no visitor number shows anywhere**: the "Leads per 100 visitors" tile says "Counter is off" and, under it, "Shown when the visit counter is on".

**Decision taken in C (2026-12-17):**
23. **One map shape per country code, and none of zero size.** Natural Earth gives Australia twice (with Ashmore and Cartier Islands, both 036); the second shape had no size, so React warned of a duplicate key and an Australian visitor would have made two keyboard stops. The script now merges features that share a code and leaves out rings with no area. About 50 countries (Singapore, Malta, Vatican City and many islands) had rounded to a point or a line at this size: they drew nothing and could not be shaded. Each is now a diamond 3 units across (about 2px) at its centre. `tests/unit/admin/world-map.test.ts` checks both rules.
24. **The status counts leave out the status filter.** `by_status` counts the leads that match every other filter (view, search, form, service, person, dates), so each pill shows what choosing it would show, and the chosen one does not turn the others to 0. "All" is their sum. Before the migration is pushed the key is absent and the pills show no numbers (the app reads it as optional).
25. **The head sticks only where the table fits.** A sticky head needs a box that does not scroll sideways, so the table's box clips instead of scrolling once it is 900px wide (a container query): at 1440 the head sticks; between 761 and about 1170px the table keeps its sideways scroll and the head scrolls with the rows. A test checks at 1440 that the head reaches the top and the table fits.
26. **The whole row already opened the lead** (the name's link stretched over the row, Stage 3), so it is unchanged. The status select stays in the filters too; the drawer opens by itself only for the filters inside it, not for a pill or a search.
27. **Pills for a state that is not a lead's status never use a status color** (DESIGN.md §14 gives each to one status): primary for on, `--error` for a problem, muted for off, `--adm-cat-7` for Owner and "Invitation sent". The icon tiles of the timeline and the logs use the category colors and two neutral tones for the same reason.
28. **One name for one thing:** "Download" everywhere (the Leads button was "Export CSV"; the log's action was "Exported leads"), "Audit log" for the log (the check was "Check the record"), "team member" (one "colleague"). The weekly email's name, "the record email", is unchanged. The test that pinned the email's old sentence now pins the new one.
29. **Day headings in the two logs are table rows** (`<tbody>` per day, a `<th scope="rowgroup">`), so the table stays one table for readers and phones. Three e2e tests that read "the first row" now skip the heading rows (`tbody tr:not(.adm-day-row)`); they check the same newest line.
30. **The Settings pills sit beside the heading, not in it**, so each region keeps its heading's name. The firm's rule shows Required or Optional rather than On/Off, which would not say which way the rule is.
31. **A hovered row keeps AA contrast.** `--text-muted` on the row hover colour (`--bg-secondary`) is 4.45:1, just under AA; it was so on main too, but no test had left the pointer on a row. Inside a hovered row `--text-muted` now takes `--text-body`. Two tests follow C's changes without checking less: the search box is found by its exact label (the filters line's "Remove the filter Search: …" link carries the word too), and the chain sentences come from `content/admin.json` instead of the old wording. The log's filter test reads the action cells as before but skips the day rows, whose `<th scope="rowgroup">` is a row header too.
32. **Admin polish (the owner's review of 2026-12-18), the arrangement of the Dashboard.** Numbers, then leads, then visits, then the lists of work. Leads over time and Goals stay first. The four category cards move up beside them (the mix of the leads just counted). When leads arrive now pairs with Time to first contact (both about time and answering; Follow-ups this week left that row, where it stretched beside the heat grid with mostly empty space). The two visitor rows follow (visits and pages; countries and the funnel from visit to client). Needs attention, Follow-ups this week and Your numbers make one row of work, then Per person and Recent leads. Nothing is dropped.
33. **The four category cards** keep two donuts (Leads by status and By form: parts of a whole, five and three parts, the total in the centre) and two bar lists (By service and How they heard: long names, up to nine options). Bars are 4px tighter a row, the donut 160px (ring still 26px) and its legend 14px, so the four come out near one height; the row then stretches them to one height and each centres its chart.
34. **Every row is one height** (the rule "cards that differ much keep their own height" is gone). A card's main part takes the spare height and centres or spreads its content; on the Visitors page the counts per day moved under the chart's "Show as a table" (the same numbers), since a 30-row table made its card 1,700px tall beside cards of 400 to 800px. The country rows go two a line from a 600px card (was 640px), so the 7-column card on the Visitors page keeps them side by side.
35. **The number cards' look is the same on the Visitors page** (its four cards), so the admin has one card look. A card that counts leads is one link (the link covers it; its name for screen readers is kept).
36. **The clock** shows the zone's IANA name with underscores as spaces ("America/New York"), then Intl's own offset ("GMT+6"; for UTC Intl writes "GMT" or "GMT+0"). It is a small client component (`useSyncExternalStore`, no state on the server, no outside request).
37. **Fields and buttons 40px**: the menu's items and the phone's menu button keep 48px (their own token), and so do the six code boxes; the field's left padding is 12px, its right padding stays (a select's arrow and the password's eye need it).

**Risks:**
- Time: C touches every admin screen. If time runs out, C is left green with what is done and what is left listed.
- The map's size: the first version (1:110m, 10 KB gzip) looked coarse in review, so it now uses 1:50m, rounded to half a unit, with relative paths: 18 KB gzip as data, about 16 KB as markup. The paths are in the HTML twice (SVG and React's data), so about 32 KB gzip in all, under the 45 KB budget.
- The country header's trust (decision 1).
- A test that depends on the time of day (`admin-visitors.spec.ts:40`, midnight Central time): re-run once and report.

## 9. Pull requests C and D (copied from the hand-over of 2026-12-17)

### C, `admin-plain-english`
**The brief:**
- Simple English in `content/admin.json`:
  - sentences of 20 words at most;
  - one name for one thing;
  - errors that say what to do next;
  - every warning keeps its meaning.
- One look everywhere: pills, colours, icon tiles, cards.
- **Leads:** status count filters, a sticky table head, the whole row opens the lead, and a filters line with "Clear all".
- **One lead:** a step line (New → Contacted → Booked → Closed), and a timeline with coloured icons and day headings.
- **Activity and Audit:** icons and day headings.
- **Team:** initials in a coloured circle; role, authenticator and status as pills.
- **Settings:** a card per topic with an On/Off pill.
- **Empty lists** say in one sentence what will appear and what to do next.
- **Saves** show a confirmation that screen readers announce (`role="status"`, the `adm-done` pattern).
- No new features, and no change to permissions, the audit log, the code step or any limit.

**The status counts need one migration (approved by the owner, 2026-12-17).**
- **Why:** `admin_leads` returns only `total`. Calling it once per status would write five more `view_list` rows to the audit log, and the brief forbids any change to the audit log.
- **The migration:** a new file, `supabase/migrations/<ts>_leads_status_counts.sql`, in one transaction. It runs `create or replace public.admin_leads` with the same 13 parameters and the body of `20261211100512_admin_v2_delete_export.sql`. It adds one key, `by_status`: for each status, the number of leads that match the current filters except the status (`private.matching_leads` with a null status). Each pill then says how many leads it would show.
- **Then:** the same owner (`lead_admin`), revoke and grant as before.
- **Expand only:** the live code ignores the new key.
- **Tests:** in `tests/db`, the old keys are unchanged (compared with a `zz_` copy of the old function), and without a status filter `by_status` sums to the total.
- **Rehearsal:** on PGlite (`tests/e2e/stubs/stub-db.mjs`). The owner gets check SQL and its expected row, as for B.

**The texts:**
- `content/admin.json` holds about 1,000 strings: dashboard 212, settings 101, team 98, lead 95, leads 88, audit 88.
- The table of old and new texts is generated by a script that compares the JSON before and after, so it is complete.
- The owner approves the table before merging.

**The screens:**
- **Leads:** status pills with counts; a sticky table head; the whole row is a link (the `th a::after` stretched link used for Recent leads); a filters line with "Clear all".
- **One lead:** the step line, and the timeline with icons and day headings.
- **Activity and Audit:** icons and day headings.
- **Team:** the initials circle, and the role, authenticator and status pills.
- **Settings:** a card per topic with an On/Off pill.
- **Screenshots:** every changed screen at 1440 and 375, from CI's artifacts, looked at before the report.

**Also in C:**
- Commit 3f17bcd, the sign-in helper's wait for the Dashboard.
- The world-map fix: one shape per country code, and no shape of zero size (section 8, decision 23).

### D, `visit-counter-on` (branched from C)
- `content/site.json`: `"visit_counter": "off"` becomes `"on"`. That one line only.
- The launch guard stays: `VISIT_TOKEN` is required.
- The Lighthouse numbers come from CI's `visits` job on D's pull request.

### The owner's steps, in order
1. Push C's migration and run its check SQL; it should return the expected row.
2. Set `VISIT_TOKEN` in Vercel and its SHA-256 in the database (`docs/runbooks/visit-counter-on.md`).
3. Merge C, then D.
