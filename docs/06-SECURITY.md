# 06 · Security

The site's strongest protection is what it does not hold: no tax documents, no SSN, no files. Only contact details from the forms reach it. Every row below is checked before launch (`09-LAUNCH-CHECKLIST.md`).

| Area | Rule |
|---|---|
| Data kept small | No field for SSN, date of birth, home address or file upload. Each form says: "Please do not include Social Security numbers or tax documents." |
| Client documents | Not stored by this site. Clients use the firm's external portal (`links.client_portal`) |
| HTTPS | HTTPS only, with the HSTS header |
| Headers | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` in `next.config.ts` (same values as the handoff `.htaccess`), plus a Content Security Policy |
| CSP, public pages | A static header in `next.config.ts`, so pages stay static and cached (`00-PERFORMANCE.md`). Allow only the site's own origin, Cloudflare Turnstile (`challenges.cloudflare.com`), and two frame hosts (`frame-src`): the booking tool's domain once `links.booking_url` is known (Calendly: `https://calendly.com`), and the Google Maps embed host `https://www.google.com` for the Contact page map once `links.map_embed_url` is filled (both iframes, both lazy). Without a nonce, Next.js needs `'unsafe-inline'` in `script-src`; that is the accepted trade-off for static pages. Also set `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`. `img-src` needs `'self' data:`: on phones the banner photo's `<img>` shows a 1×1 data-URI GIF so that phones download no photo (`src/components/sections/banner.tsx`) |
| CSP, `/admin` | Nonce-based, set in `src/proxy.ts`, which matches `/admin/:path*` only |
| Caching | Lead data is never stored in a shared cache. Admin responses are `private, no-store`. No cache server holds personal data |
| Forms | Server-side Zod validation (the same schema as the browser, `src/lib/forms/schema.ts`); every select and radio value must be one of the options in `content/site.json`; length limits from `src/lib/forms/limits.ts`, each within the `leads` table's checks (message 2,000 characters; the table allows 5,000); Turnstile token verified on the server; honeypot field `website`; a form sent in under 3 seconds is dropped. Line breaks are removed from everything used in an email header and every value is escaped in the email body |
| Rate limit | A Vercel Firewall rate-limit rule on form POST requests |
| Database | RLS on every table; the public has no access; the secret key only in `server-only` code (`05-DATABASE.md`) |
| Admin | Invitation only; public sign-up off; MFA required (`aal2`); every view, change and export in `audit_log`; `/admin` is `noindex` and disallowed in `robots.txt` |
| Secrets | Only in Vercel environment variables and the local `.env.local`. `.env*` is never committed (only `.env.example`). Secret-scanner hook and GitHub push protection on. The hook's `KNOWN_FALSE_POSITIVES` list (`.claude/hooks/secret-scanner.py`) skips one named rule for one exact file path, never a whole file; add an entry only after checking every match by hand |
| Logging | Never log secrets or the contents of a lead |
| Dependencies | `package-lock.json` committed; CI runs `npm ci` and `npm audit --audit-level=high`; Dependabot on; dependency cooldown setting on |
| Accounts | GitHub, Vercel, Supabase, Resend, Cloudflare and the domain registrar are all in the firm's name, each with 2FA |
| Email | SPF and DKIM records for Resend, plus DMARC. MX records are not touched |
| Lead retention | The firm decides after how many months a lead is deleted; the Privacy Policy states it (open item) |
| Backups | Daily database backups on Supabase Pro. Code on GitHub |
| Third-party scripts | None beyond Turnstile and the booking embed. Google Analytics only if the firm asks, and then the Privacy Policy must say so |
| Review before launch | Run the `vulnerability-scanner` and `code-review` skills. Try to read `leads` with the publishable key and confirm it fails |

## What Phase 6 needs from the forms (built in Phase 4)

The lead forms send since Phase 4. The CSP and the rate limit are Phase 6; this is what they must allow and cover:

- **CSP, public pages:** `script-src` and `frame-src` need `https://challenges.cloudflare.com` (the Turnstile script `…/turnstile/v0/api.js?render=explicit` and its iframe). `connect-src 'self'` is enough for the form: the browser talks only to the site (the Server Action is a POST to the page's own address); Resend, Supabase and Cloudflare siteverify are called from the server, never from the browser. `form-action 'self'` (already in the list above) covers the `method="post"` fallback.
- **Rate limit (Vercel Firewall):** the form posts are `POST` requests with a `Next-Action` header. The forms post to `/`, `/contact` and `/free-consultation`, but Next.js accepts a Server Action posted to **any** page of the app and forwards it, so the rule must match every `POST` with a `Next-Action` header, on every path (no public page takes any other `POST`). Validation and the call to Cloudflare's siteverify happen before the token is known to be good, so without a limit each request costs the site work for free. Turnstile, the honeypot and the 3-second check stay in place; the limit is the extra layer.
- **Body size:** Server Action requests are limited to 64 KB (`experimental.serverActions.bodySizeLimit` in `next.config.ts`, Phase 4); the largest valid lead is about 3 KB.
- **Turnstile hostname:** the server accepts any token Cloudflare calls valid; it does not compare siteverify's `hostname` (Cloudflare's testing keys answer `example.com`). Keep the production widget's hostname list in Cloudflare to the live domain only (launch checklist); Phase 6 can add the hostname check with the live domain.
- **Client IP:** `clientIp()` in `submit-lead.ts` is passed to Cloudflare only. Do not reuse it for rate limits or logs: the fallback `x-forwarded-for` hop can be set by the client when Vercel's edge is not in front; use `ipAddress()` from `@vercel/functions` instead.
- **Variables that must stay unset in Vercel:** `RESEND_DEBUG` (makes the Resend library print error bodies, which can quote the visitor's address), `RESEND_BASE_URL` (sends the API key to another host), `NODE_OPTIONS` (could preload code; the e2e stub uses it in tests only).
- **Preview deployments** have the real keys and accept real leads behind the Vercel login, but the launch guard runs only with `CONTENT_MODE=production`: check by hand that Preview does not hold a Turnstile testing secret.
- **Server-side calls** (no CSP effect, for the WISP and the firewall's outbound view): `https://challenges.cloudflare.com/turnstile/v0/siteverify`, `https://api.resend.com`, and the Supabase project URL (`NEXT_PUBLIC_SUPABASE_URL`, `/rest/v1/leads`).
- **Secrets:** `SUPABASE_SECRET_KEY`, `RESEND_API_KEY` and `TURNSTILE_SECRET_KEY` are read only in `src/lib/forms/env.ts`, imported only by `server-only` modules (`store.ts`, `email.ts`, `turnstile.ts`) that only the Server Action `src/actions/submit-lead.ts` uses. Logs carry short failure codes only (`[submitLead] lead not stored (db:23514)`), never lead contents or keys.
- **Launch guard:** with `CONTENT_MODE=production` the build is refused while a form variable is missing or a Cloudflare Turnstile testing key is set (`src/lib/forms/launch-guard.ts`, run by the content gate and again by the form section during the build).

## The firm's own duty

Under the FTC Safeguards Rule, tax and accounting professionals in the United States must keep a written information security plan (WISP); IRS Publication 5708 gives a template. This site stores leads, and four outside services touch that data (Vercel, Supabase, Resend, Cloudflare). Tell the firm so it can add them to its WISP. Writing the WISP is the firm's job, not this project's, and this note is not legal advice.
