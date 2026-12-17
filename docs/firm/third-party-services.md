# Facts for the Privacy Policy: outside services the website uses

For the firm, to write the Privacy Policy's "Third-party services" paragraph in its own words. These are facts about the site as built, taken from the code on 2026-12-14 (Google reviews added 2026-12-15). They are not the policy text. The Privacy Policy's "Third-party services" paragraph was written from them on 2026-12-15 (the firm left the wording to the developer, D40) and waits for the CPA's approval (D38). If the site changes (for example a booking link, a map or Google Analytics is added), this list must be checked again. Checked again on 2026-12-16 for the move to www.shcpausa.com, the accounts in the firm's name and the new "Admin Login" link (a plain link to the site's own staff admin): no outside service was added or removed.

## 1. Services that receive information

- **Vercel (hosting).** Every page, picture and form submission passes through Vercel, the company that hosts the site. Like any web host, Vercel receives each visitor's IP address and browser details when a page is opened, to deliver the site and protect it. The site adds no Vercel analytics or tracking tools.
- **Cloudflare Turnstile (spam check on the forms).** Each of the three lead forms (the Contact page, the Home page form and the call-back request) has a spam check from Cloudflare. Its script loads only when a visitor starts to use a form (focuses or touches it) or scrolls it into view, never when a page first opens. Cloudflare then sees the visitor's IP address and browser details, to tell people from automated programs. When the form is sent, the site's server asks Cloudflare whether the check passed, and sends the visitor's IP address with that question.
- **Resend (email delivery).** When a visitor sends a form, the site's server sends the request to the firm by email through Resend: the details the visitor typed (name, company, email, phone, preferred contact, industry, service, best time to call, how they heard about the firm, whether they want updates, and their message). The email goes only to the firm's own address. When the visitor gave an email address, the firm can reply to it directly.
- **Supabase (database).** The same form details are stored in the firm's database at Supabase, so the firm's staff can follow up in the staff admin. The IP address and browser details of the visitor are **not** stored with the request. Access is limited to the firm's signed-in staff.

## 2. Services that receive nothing unless the visitor clicks

- **Google Maps.** The "Get directions" links (Contact page and footer) open Google Maps in a new tab. Nothing is sent to Google until the visitor clicks. The site does not tell Google which page the visitor came from (the link carries no referrer).
- **The client portal.** "Client Login" opens the firm's existing client portal (securefirmportal.com) in a new tab, only when clicked. The portal is a separate service with its own privacy terms; the website sends it nothing.
- **Facebook.** The footer, and the top bar on wide screens, link to the firm's Facebook page, opened in a new tab only when clicked, with no referrer.
- **Google reviews** (since 2026-12-15). The footer, and the top bar on wide screens, link to the firm's Google Business Profile reviews, right after Facebook, opened in a new tab only when clicked, with no referrer.

## 3. Not used

- **No analytics or advertising trackers.** No Google Analytics, no Meta (Facebook) pixel, no advertising tags. The site sets no cookies for visitors.
- **No fonts or scripts from Google at visit time.** The site's fonts are stored with the site itself.
- **No map on the Contact page yet.** If the firm adds the optional map later, it stays closed until the visitor chooses "Show map"; only then does the visitor's browser contact Google Maps. The policy would then need to mention it.
- **No booking calendar.** The firm has no booking link today.
- **The site's own visit counter is off.** If the firm turns it on, its facts are in `docs/runbooks/visit-counter-on.md`, section 1, and the Privacy Policy needs a paragraph about it first. Since Admin v3 the counter also counts visitors by country (a count per day, from the country Vercel works out from the IP address; no address is stored). The owner's reading, 2026-12-17: the Privacy Policy's words "pages visited, device type and approximate location" cover a country count, so the policy is not changed for it.

## 4. For the firm's staff only (not visitors)

These concern people who sign in to the staff admin, not website visitors. The firm may or may not want to mention them in the public policy.

- **Supabase** also handles the staff sign-in (email, password and authenticator app).
- **Cloudflare Turnstile** also protects the staff sign-in page.
- **Resend** sends the staff invitation and password-reset emails (on behalf of Supabase), the Monday record email of the daily job (numbers and fingerprints only, no lead details), and the email to a team member when someone else gives them leads (how many, by whom and a link; no lead details; sent to the team member's sign-in address).
