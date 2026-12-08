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
| Forms | Server-side Zod validation; length limits (message 5,000 characters); Turnstile token verified on the server; honeypot field `website`; a form sent in under 3 seconds is dropped |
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

## The firm's own duty

Under the FTC Safeguards Rule, tax and accounting professionals in the United States must keep a written information security plan (WISP); IRS Publication 5708 gives a template. This site stores leads, and four outside services touch that data (Vercel, Supabase, Resend, Cloudflare). Tell the firm so it can add them to its WISP. Writing the WISP is the firm's job, not this project's, and this note is not legal advice.
