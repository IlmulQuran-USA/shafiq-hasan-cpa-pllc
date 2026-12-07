# 02 · Deployment, Configuration and Maintenance Guide (for the IT expert)

This site is a **static website** (HTML/CSS/JS) plus an optional one-file PHP form handler.
It can run on almost any hosting: shared cPanel hosting, a VPS (Apache or Nginx), or any static host.
Nothing is tied to a specific provider.

**Your job, in order:** 1) fill in missing information → 2) add photos → 3) get the content reviewed → 4) build → 5) set up hosting and the form email → 6) upload → 7) switch DNS → 8) SSL → 9) redirects, analytics, Search Console → 10) test → 11) hand over all logins to the firm.

---

## 1. Requirements

- **Python 3.8 or newer** on the computer used to build the site (Windows, Mac or Linux). No packages to install.
- Hosting with **HTTPS**. If you use the included `contact.php`, the hosting needs **PHP 7.4+** with working email (SMTP strongly recommended).
- Access to the **domain registrar / DNS** for the website domain (owned by the firm).

## 2. Look at the preview

Open `dist-preview/index.html` in any browser. Everything shown in **yellow** is missing information. Blue notes mark content that must be reviewed. Forms do not send in the preview.

## 3. Fill in information (no coding)

- `content/site.json`: business name, phone, WhatsApp, email, address, hours, links (portal, booking, social), form email, analytics ID, menu, industries.
- `content/pages/**.json`: the text of each page, section by section.
- Replace every `{{TODO: ...}}` with the real value (keep the surrounding quotes). For social links the firm doesn't use, write `NONE`.
- Values like `{{business.phone}}` are shortcuts that insert values from `site.json` — leave them as they are.
- Validate JSON if you edit by hand (e.g. any JSON validator, or `python3 -m json.tool file.json`). A missing comma is the most common mistake.

Run `python3 src/build.py --preview` and check `docs/generated/TODO-REPORT.md` until it is empty.

## 4. Photos

Save photos into `src/assets/img/photos/` using the **exact file names** in `docs/generated/IMAGE-REPORT.md`. Recommended size: max 2000 px wide, JPG, under 300 KB (e.g. compress with squoosh.app). The builder uses a photo automatically when the file exists. Licensing rules: `docs/05-Images-and-Licensing.md`.

## 5. Content review (required)

Sections with a `"review"` note (listed in `docs/generated/REVIEW-REPORT.md` and `docs/04`) contain tax, accounting, legal or business claims. After the firm approves the text, add `"reviewed": true` next to `"review"` in that section. The live build refuses to run until every flagged section is reviewed.

## 6. Build the live site

```bash
python3 src/build.py
```

- Output: `dist/` — this is the complete website to upload.
- The build **stops** and lists what is missing if any yellow item or unreviewed section remains. (`--force` exists for testing only; never publish a forced build.)
- The build also creates `sitemap.xml`, `robots.txt` and `contact-config.php` (form settings).

## 7. Contact form and email

Forms post to the address in `site.json → forms.form_action`.

**Option A — included PHP handler (default: `contact.php`).**
1. Set `forms.notify_email` in `site.json` (who receives messages). Rebuild.
2. On the hosting, make PHP mail go through **SMTP** (cPanel: Email → Email Deliverability; or ask the host). PHP `mail()` without SMTP often lands in spam.
3. Add/verify **SPF, DKIM and DMARC** DNS records for the domain so form emails are trusted. Your email provider (Google Workspace, Microsoft 365, etc.) gives the exact records.
4. Send a test from each form (Contact, Home, Free Consultation). Check inbox and spam.
5. `contact-config.php` is blocked from public access by `.htaccess`. On Nginx, add the deny rule in section 11.

**Option B — form service (no PHP needed).** Create a form at a provider you choose (e.g. Formspree, Basin, Getform), copy its endpoint URL into `forms.form_action`, rebuild. Field names are standard (`first_name`, `email`, `phone`, `service`, `message`…). The hidden field `website` is a spam trap; configure the service to reject submissions where it is filled, or ignore it.

**Spam protection included:** hidden trap field + minimum time check (PHP). If spam becomes a problem, add Cloudflare Turnstile or Google reCAPTCHA (both free) to the form template in `src/build.py → form_html()` and verify the token in `contact.php`.

**Privacy:** the form tells visitors not to send tax documents or SSNs. The PHP handler emails messages and stores nothing.

## 8. Booking (Free Consultation page)

Create the booking page in the firm's own account (Calendly, Google Calendar appointment schedules, Microsoft Bookings, etc.). Paste its public link into `site.json → links.booking_url`. The page embeds it and also shows an "Open booking page" button. If the tool blocks embedding, the button still works.

## 9. Hosting and upload

Any of these work:
- **Shared hosting (cPanel / Plesk):** upload the **contents** of `dist/` into `public_html` (or the domain's web root) using File Manager or SFTP. Make sure the hidden `.htaccess` file is uploaded.
- **VPS with Apache:** same as above; ensure `AllowOverride All` so `.htaccess` works.
- **VPS with Nginx:** upload `dist/` and use the config in section 11.
- **Static hosts** (no PHP): use form Option B. Redirects must be recreated in that host's format.

Keep the old ProSites site running until the new site is live and tested.

## 10. DNS (domain)

1. Decide the final domain (`site.json → site.domain`). If the domain changes, the old domain must redirect (301) to the new one.
2. At the DNS provider, point the website records to the new hosting:
   - `A` record for `@` → hosting server IP
   - `CNAME` for `www` → `@` (or the host's value)
3. **Do NOT change MX records** (email) unless email is also moving. Changing MX stops company email.
4. Lower the TTL (e.g. 300 seconds) a day before switching, so changes spread quickly. DNS can take up to 24–48 hours.
5. The domain must be registered in the **firm's** name and account.

## 11. SSL / HTTPS and Nginx

- Install a free certificate (Let's Encrypt / AutoSSL in cPanel) or the host's SSL. Then confirm `.htaccess` redirects http → https.
- After HTTPS works on every page, you may enable HSTS (line is commented in `.htaccess`).

**Nginx example** (adjust paths):
```nginx
server {
  listen 443 ssl http2;
  server_name www.example.com example.com;
  root /var/www/shafiqhasancpa/dist;
  index index.html;
  error_page 404 /404.html;
  location = /contact-config.php { deny all; }
  location ~ \.php$ { include fastcgi_params; fastcgi_pass unix:/run/php/php-fpm.sock; fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name; }
  location / { try_files $uri $uri/ =404; }
  add_header X-Content-Type-Options nosniff;
  add_header X-Frame-Options SAMEORIGIN;
  add_header Referrer-Policy strict-origin-when-cross-origin;
  # Old-URL redirects: convert the RewriteRule lines in src/static/.htaccess, e.g.
  # rewrite ^/payrollservice\.php$ /services/payroll/ permanent;
}
server { listen 80; server_name www.example.com example.com; return 301 https://$host$request_uri; }
```

## 12. Redirects from the old site

`src/static/.htaccess` already sends the old ProSites URLs (e.g. `/smallbiz.php`, `/irs-backtaxes.php`) to the new pages with 301 redirects, which keeps old links and bookmarks working. After launch, check Google Search Console → Pages → "Not found (404)" for 2–4 weeks and add any missing redirects.

## 13. Analytics (optional)

Create a Google Analytics 4 property in the **firm's** Google account, copy the Measurement ID (`G-XXXXXXX`) into `site.json → analytics.ga4_id`, rebuild. Leave it empty to disable. If analytics is enabled, update the Privacy Policy and check whether a cookie notice is required for your visitors (the firm should decide; this is a legal question).

Suggested key events to mark in GA4: form submits (visits to `/thank-you/`), clicks on `tel:` and `wa.me` links.

## 14. SEO setup (basics included)

Included in the build: unique page titles and descriptions, one H1 per page, clean URLs, canonical tags, Open Graph tags, `AccountingService` schema on the home page, `sitemap.xml`, `robots.txt`, fast loading (no frameworks, no external fonts), mobile-friendly design, alt text.

After launch:
1. Add the site to **Google Search Console** (firm's account), verify the domain (DNS), submit `https://DOMAIN/sitemap.xml`.
2. Optional: Bing Webmaster Tools.
3. Update the **Google Business Profile**: same name, address, phone as the site; website link; booking link.
4. Test the schema at https://search.google.com/test/rich-results.

> **No guarantee of rankings.** SEO basics help Google understand the site, but rankings depend on competition, reviews, content, links and Google's own systems. Nobody can guarantee a position.

## 15. Security

- Static HTML has a very small attack surface. Keep the hosting control panel, SFTP and DNS accounts protected with strong passwords and **two-factor authentication**.
- Keep PHP updated on the server (if using `contact.php`).
- Security headers are set in `.htaccess` (section 11 for Nginx).
- Never put passwords, API keys or client data in the content files or the public folder.
- The client portal (for documents) is a separate service; link to it — do not build document uploads into the website.

## 16. Backups

- The whole site is this folder. Keep it in a **private Git repository owned by the firm** (GitHub, GitLab, Bitbucket) or at least as dated ZIP files in the firm's cloud storage.
- Back up after every change. Restoring = upload `dist/` again.
- Most hosts also offer automatic backups — turn them on.

## 17. Updating content later

1. Edit text in `content/…json` (or replace photos in `src/assets/img/photos/`).
2. `python3 src/build.py --preview` → check.
3. `python3 src/build.py` → upload the changed files from `dist/`.
4. Every year: update `site.json → site.copyright_year`, review tax-related text, check links.

**Common changes:** phone/email/address → `site.json → business` · menu → `site.json → nav` · add an industry → `site.json → industries` · new page → copy a page JSON in `content/pages/`, change its text, add it to `nav` or `footer.quick_links` · colors → top of `src/assets/css/style.css`.

## 18. Final test checklist (on the real hosting)

- [ ] Every page opens on desktop, tablet and phone; menu and dropdown work
- [ ] Phone, WhatsApp and email links work; mobile bottom bar shows
- [ ] All three forms deliver email (check spam) and show the Thank You page
- [ ] Booking calendar opens
- [ ] Client Login link works
- [ ] HTTPS padlock on every page; http redirects to https
- [ ] 5–10 old ProSites URLs redirect to the right new pages
- [ ] Unknown URL shows the 404 page
- [ ] `robots.txt` allows indexing; `sitemap.xml` lists the real domain
- [ ] No yellow marks or blue notes on the live site
- [ ] Mobile PageSpeed (pagespeed.web.dev) checked

## 19. Handover to the firm

Give the firm, in its own name: domain registrar login, DNS login, hosting login, SFTP details, Git repository (if used), booking tool, form service (if used), Google Analytics and Search Console access, and a ZIP of the final folder. **The firm should own every account.** Cancel ProSites only after the new site, email and client portal replacement all work.
