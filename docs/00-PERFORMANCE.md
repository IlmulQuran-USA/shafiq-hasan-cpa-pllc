# 00 · Performance and caching — priority 1

The site must be superfast on phones and computers. In every design and engineering decision, speed is the first priority. Only two things outrank it: the security rules and the content rules in `CLAUDE.md`, because those are limits, not preferences.

The Next.js facts below come from the documentation that ships with the installed version (`node_modules/next/dist/docs/`). Read the page named there before using an API; this version differs from older ones.

## 1. The rule that makes the site fast

**Every public page is static.** It is built once, stored on Vercel's CDN, and served from the location nearest the visitor. No public page runs server code or touches the database when someone opens it.

This is enforced by the build, not by habit:

```tsx
// src/app/(site)/layout.tsx
export const ensureStatic = "navigation";
```

With this line, `next build` (and `next dev`) fails if any public page reads `cookies()`, `headers()`, server-side `searchParams`, or data that is not cached. Tested on 2026-12-07 with Next.js 16.5.0: a page that read request headers stopped the build. Never remove this line and never set it to a weaker value to get a build through.

What follows from it:

- Load content with a static `import` of the JSON files. No file or network reads while rendering.
- The 5 service pages are 5 static route files (`(site)/services/<slug>/page.tsx`), each naming its content key and rendering the shared `ServicePage`. There is no `/services/[slug]` route: with Cache Components, `dynamicParams = false` is not available, so a dynamic route would render an unknown slug on the server. With explicit routes an unknown address gets the static 404 and no server code runs (owner decision, 2026-12-08). `tests/unit/site/service-routes.test.ts` keeps the route files and `content/pages/services/*.json` in step.
- Forms use Server Actions. The action runs only when a form is sent; the page that shows the form stays static.
- `/admin` lives outside `(site)` and is the only dynamic part.
- **The visit counter is the one agreed exception** (admin v2 Stage 6, owner decision; `docs/admin-v2-plan.md` G):
  - The firm's setting `analytics.visit_counter` in `content/site.json` is read when the site is built. `"off"` (the default) leaves the beacon out of the build entirely (`next.config.ts` writes the setting in as a constant), so every public page is byte-for-byte as before, sends nothing and stores nothing; `/v` writes nothing.
  - `"on"`: every public page carries `<VisitBeacon/>` (`src/components/layout/visit-beacon.tsx`, a client component that renders nothing). It sends one `GET /v` per page view, same origin, without cookies, after the `load` event, once the page is visible and the browser is idle (at most 3 seconds later). It never delays rendering or an interaction.
  - `/v` (`src/app/v/route.ts`) is outside `(site)` and outside every page: it is the only public route that runs server code on a visit. It answers an empty `204` with `Cache-Control: no-store` at once and writes the count afterwards (`after()`).
  - The pages stay static and cached; `ensureStatic`, the public CSP (`connect-src 'self'` already covers `/v`) and the Lighthouse budget are unchanged. Nothing else may use this exception.
- `src/proxy.ts` matches `/admin/:path*` only. A public request never runs the proxy.
- Public pages get their Content Security Policy as a static header in `next.config.ts`. A nonce-based policy forces every page to render per request, so nonces are used on `/admin` only (see `06-SECURITY.md`).

## 2. Cache at every layer

| Layer | What is cached | How |
|---|---|---|
| Build | All 16 public pages as finished HTML | `ensureStatic = "navigation"` |
| CDN (Vercel) | HTML, JS, CSS, fonts, optimized images, near the visitor | Automatic for static output. Do not add headers that turn it off (`no-store`, `private`) on public routes |
| Browser | JS, CSS and fonts under `/_next/static/` (hashed file names, cached for a year, automatic). Optimized images for 31 days (`images.minimumCacheTTL` in `next.config.ts`) | Next.js defaults + `next.config.ts` |
| Client navigation | The shell of each route is prefetched and kept in the browser, so moving between pages feels instant | `cacheComponents` + `partialPrefetching` (already on). Use `<Link>` for every internal link, never a plain `<a>` |
| Server functions | Anything computed on the server that is the same for everyone (for example the search index) | `"use cache"` with `cacheLife`. The result is computed at build time and becomes part of the static output |
| Localhost | The same server cache as production, in memory and on disk under `.next/cache`. The dev server also keeps its compile cache on disk, so restarts are warm | Built in. To see real cache behavior locally, run `npm run build && npm run start`; `npm run dev` re-renders on purpose |
| Database | Public pages make zero queries, which is faster than any cache. Admin queries use the two indexes (`created_at desc`, `status`), fetch one page of rows at a time (25), and select only the columns shown | `05-DATABASE.md` |

### No separate cache server (Redis), and why

- Public pages never reach the database, so there is nothing for a cache server to speed up.
- The only database data is leads: names, phones, emails, messages. Putting that in a shared cache would create a second copy of private data with weaker protection than RLS + MFA. Lead data is never cached in any shared cache. Admin responses are sent with `Cache-Control: private, no-store`.
- The Next.js server cache already works on localhost and on Vercel without one.

Add a remote cache only if one of these becomes true: a public page must show data that changes in the database (for example reviews managed in the admin), or the site moves off Vercel to several self-hosted servers. Then use `"use cache: remote"` with `cacheHandlers` (a Redis handler), for public data only. Ask the owner first.

## 3. Assets

**Images**

- Every photo goes through `next/image`, with `width` and `height` (or `fill` in a sized box) and a correct `sizes` value.
- Formats AVIF then WebP (`images.formats` in `next.config.ts`).
- The one image at the top of a page (hero or banner) gets `preload`. Everything else lazy-loads. (`priority` is deprecated in Next.js 16.)
  - Preload only where it was measured to help. About: on tablets and desktops the photo of Shafiq Hasan is the largest paint and is preloaded; on phones it is a 104px square beside the heading, lazy-loaded, because an early fetch there held back the text that is the largest paint (measurements in `src/components/sections/profile.tsx`).
  - A preload limited to some screens (`media`) is a `<link rel="preload">` element rendered on its page, with no `href`, as the service banner and About do. Never react-dom `preload()` in a Server Component, and never such a `<link>` with an `href`: both travel in the prefetch data of every page that links there, and desktop visitors then download photos of pages they never open (found in Phase 7: Home, Contact and Services downloaded the About photo and the banners). `tests/e2e/photos.spec.ts` checks that a page downloads only its own photos.
- A photo must not be the largest thing on a phone's first screen unless it was measured to stay inside the budget: Lighthouse's simulation then counts every script that finished loading before the first paint (About with a full-width portrait: LCP 3.0–3.2 s, Phase 7).
- Source files: JPG or WebP, at most 2000px wide, under 300 KB; the shape and size of each photo are in `docs/handoff/07-Photo-Requirements.md`.
- A replaced photo keeps showing for returning visitors for up to 31 days. For an immediate change, give the new photo a new file name and update the content file.
- Icons are inline SVG from Lucide, imported one by one. No icon font.

**Fonts**

- `next/font` only: self-hosted, preloaded, `display: "swap"`, `latin` subset.
- Two families, few weights: Lato 700 for headings and the menu; Source Sans 3 (variable) for text.
- Give both a system fallback so the text does not jump when the font arrives.

**JavaScript**

- Server Components by default. `"use client"` only where the browser must react: mobile menu, services dropdown, search box, the forms, and the visit counter's beacon (§1, rendered only when the firm turns the counter on).
- Prefer HTML and CSS over JavaScript: `<details>` for FAQs, CSS for hover and sticky effects.
- No animation, carousel, date or utility libraries. A new client-side dependency needs a stated reason and its gzip size in the pull request.
- Motion follows DESIGN.md §9: CSS and the built-in View Transitions only; transform and opacity only.
- Third-party code loads late and only where used:
  - Cloudflare Turnstile: load its script when the form scrolls into view or gets focus, not on page load.
  - Booking calendar: show a button or light placeholder first; load the iframe when the section is in view or the visitor clicks. Built as a native `loading="lazy"` iframe in a box of fixed height (no JavaScript).
  - Contact page map (optional): inside a closed `<details>` "Show map", a `loading="lazy"` iframe in a box of fixed height. Nothing is fetched from the map host until the visitor opens it; `tests/e2e/contact.spec.ts` proves it in Chromium and WebKit.
  - Google Analytics: off unless the owner asks.
- The search index loads when the search box opens, not before.

**No layout shift**

Reserve the space before content arrives: image dimensions, the booking iframe's height, the Turnstile widget's box (65px tall), the sticky header (80px) and the mobile bottom bar.

## 4. Budget

Measured with Lighthouse in mobile mode on the Vercel preview, for every public page.

| Metric | Budget |
|---|---|
| Lighthouse Performance | 95 or higher |
| Largest Contentful Paint (LCP) | 2.0 s or less |
| Cumulative Layout Shift (CLS) | 0.05 or less |
| Total Blocking Time (TBT) | 150 ms or less |
| Lighthouse Accessibility, Best Practices, SEO | 95 or higher each |

After launch, real-visitor Core Web Vitals in Google Search Console must stay "Good" (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1).

A page that misses the budget is not done. Find the cause and fix it; do not raise the budget.

## 5. How it is enforced

1. `ensureStatic = "navigation"` fails the build when a public page stops being static.
2. Lighthouse CI (`@lhci/cli`) runs in GitHub Actions on every pull request against the built site, with the budget above as assertions (`lighthouserc.json`, the median of 3 runs: `aggregationMethod: "median"` on every assertion). Set up in Phase 0 (`07-BUILD-PLAN.md`). The `is-crawlable` audit is skipped because preview pages are `noindex` by design; crawlability is checked on the production domain at launch (`09-LAUNCH-CHECKLIST.md`).
   - **Every public route** is in `lighthouserc.json` (all 15 pages, the 404 page at `/no-such-page`, and the two `/dev/components` pages), and a test fails when a page is added without it (`tests/e2e/seo.spec.ts`). Since Phase 7 the job runs in two parallel shards (`scripts/lighthouse-shard.mjs` takes every second route), so adding routes does not lengthen CI; add a shard before dropping a route or a run.
   - **Why "median", not "median-run" (changed 2026-12-10, owner decision).** "median-run" asserts one representative run, picked by first paint and time to interactive, not by LCP. Lighthouse's simulation has a quirk: when it records the largest paint 1 µs after the first paint (the same paint in practice), it estimates LCP through its image path and counts all the JavaScript. That happened in single runs of text-only pages: CI run 48473401083, Payroll 2.75 s and Free Consultation 2.98 s; its re-run, Privacy 2.13 s; run 48471061686, Home 3.29 s. Each time the other two runs gave 1.21 s, and "median-run" picked the outlier. "median" takes the middle value of the 3 runs for each metric. No limit changed.
   - **Warm-up before the measured runs (CI only, owner decisions 2026-12-10 and 2026-12-11).** `scripts/lighthouse-serve.mjs` starts the server, requests each of the shard's routes once with the files its HTML names, then loads the shard's first route once in the Chrome Lighthouse CI uses (`scripts/lighthouse-chrome.mjs`) and closes it. Only then is Lighthouse told the server is ready. Why: the first measured run of a job had met a cold server, then a cold browser. On /about in CI run 48678509742 the first run's main thread did 3.5 times the work of the next two on the same HTML (TBT 1134 ms against 46 and 49 ms) while the server answered in 43 ms. Over 60 CI runs, every run over the LCP limit that was not the 1 µs quirk was the first run of a job. Nothing is measured in the warm-up, and nothing is retried: the routes, the 3 runs, the median and the limits are unchanged.
   - **Every run stays visible:** after each Lighthouse step, `scripts/lighthouse-runs.mjs` prints every run of every route in the CI log (LCP, Performance, FCP, TBT), marks a run over the LCP limit with `!` and a run with the 1 µs quirk with `*`.
   - **The limits are tested:** `tests/unit/lighthouse/lighthouserc.test.ts` fails when a limit in `lighthouserc.json` is loosened, an assertion is dropped or set below "error", a route is not asserted, the aggregation is not "median", the runs drop below 3, or the throttling is overridden.
   - **The 404 page** answers with status 404, which Lighthouse refuses unless `ignoreStatusCode` is set. Its budget is the same; only its SEO category is replaced by the individual SEO audits except `http-status-code`, which must fail on a real 404 (`assertMatrix` in `lighthouserc.json`).
   - **Photos:** the CI job `photos` builds with stand-in photos of real size and weight (`scripts/stand-in-photos.mjs`, never committed) and runs `tests/e2e/photos.spec.ts` and Lighthouse on Home, About and Tax Services. It proves §3 for photos: the right width and format for each screen, only the first-screen photo preloaded, no layout shift, no photo downloaded by a page that does not show it, and on About on phones a small photo beside the heading with text as the largest paint. When the firm's photos arrive, the stand-in step fails on purpose (it never overwrites a photo) and is removed; the same checks then run on the real photos.
3. `CLAUDE.md` §3: every page gets a Lighthouse mobile run before it is called done, and the scores go in the pull request.
4. `09-LAUNCH-CHECKLIST.md`: the budget is checked again on the production domain.
