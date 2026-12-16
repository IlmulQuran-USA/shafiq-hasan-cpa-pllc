# 08 · Setup (one time)

Run everything in Git Bash, from the project folder `F:/Shafiq Hasan CPA PLLC/shafiq-hasan-cpa-pllc`. Values in CAPITALS (`FIRM-ORG`, `YOUR_PROJECT_REF`) are yours to replace.

Steps 1, 2, 7 and 8 were rehearsed on 2026-12-07 with Next.js 16.5.0: lint, type-check and build passed, the redirects and security headers answered correctly, and the static-pages guard stopped a build that read request data. (The rehearsal build ran without the default web fonts, because the test machine could not reach Google Fonts.)

## Step 0 — Tools

```bash
node -v      # 20.9 or newer
npm -v
git --version
gh --version # if missing: winget install GitHub.cli
claude --version
```

## Step 1 — Create the Next.js project

The folder already holds `.claude/`, so the project is created in a temporary folder and moved in.

```bash
cd "/f/Shafiq Hasan CPA PLLC/shafiq-hasan-cpa-pllc"
npx create-next-app@latest web-tmp --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --skip-install --disable-git --no-agent-feedback --yes
shopt -s dotglob
mv -n web-tmp/* .
shopt -u dotglob
rmdir web-tmp || ls -A web-tmp
npm pkg set name=shafiq-hasan-cpa-pllc
npm install
```

If `rmdir` lists leftover files, a file of the same name was already in the folder; look at both before deleting `web-tmp`.

## Step 2 — Unpack the starter pack

Put `shafiq-hasan-cpa-starter.zip` in `F:/Shafiq Hasan CPA PLLC/` (one level above the project), then:

```bash
[ -f CLAUDE.md ] && mv CLAUDE.md CLAUDE.old.md
unzip -o "../shafiq-hasan-cpa-starter.zip" -d .
rm -f src/app/favicon.ico
```

This adds `CLAUDE.md`, `DESIGN.md`, `.env.example`, `.github/workflows/ci.yml`, `content/`, `docs/` (starting with `00-PERFORMANCE.md`), `src/app/icon.svg` and `src/app/opengraph-image.png`. The new `CLAUDE.md` already contains the earlier frontend rules, so `CLAUDE.old.md` can be deleted after a look. Run this step once only: running it again would overwrite later edits to `content/`.

## Step 3 — Packages

```bash
npm install @supabase/supabase-js @supabase/ssr zod react-hook-form @hookform/resolvers resend @marsidev/react-turnstile server-only
npm install -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @playwright/test @axe-core/playwright prettier prettier-plugin-tailwindcss tsx supabase
npx playwright install chromium
npm pkg set scripts.typecheck="next typegen && tsc --noEmit" scripts.test="vitest run" scripts.e2e="playwright test" scripts.format="prettier --write ."
```

## Step 4 — shadcn/ui

```bash
npx shadcn@latest init
npx shadcn@latest add button card input textarea select checkbox label accordion sheet navigation-menu dialog table badge dropdown-menu sonner
```

## Step 5 — Claude Code skills and tools

```bash
bash docs/setup/install-skills.sh
```

It installs 16 skills and the Playwright MCP server, and skips whatever is already installed. Then these three, one at a time (they hit GitHub's rate limit when run quickly; if one fails with 403, wait a few minutes and run it again):

```bash
npx claude-code-templates@latest --command testing/generate-tests
npx claude-code-templates@latest --hook security/secret-scanner
npx claude-code-templates@latest --setting environment/dependency-cooldown
```

**Windows:** the skills CLI cannot create the link from `.claude/skills` to `.agents/skills`, so it leaves the skills only in `.agents/skills`. Claude Code loads only `.claude/skills`. After installing, copy every skill that is missing across (`cp -r .agents/skills/<name> .claude/skills/`), then check with `ls .claude/skills` that every skill in `.agents/skills` is there.

## Step 6 — Environment file and .gitignore

```bash
cp .env.example .env.local
printf '\n!.env.example\n.claude/settings.local.json\nCLAUDE.old.md\n' >> .gitignore
```

Fill `.env.local` as the accounts are created (steps 9 and 10, Resend, Cloudflare Turnstile).

## Step 7 — ESLint: skip skills and documents

Without this, ESLint also checks the scripts inside `.claude/skills/` and the lint step fails.

`eslint.config.mjs` — existing:

```js
    "next-env.d.ts",
  ]),
```

New:

```js
    "next-env.d.ts",
    // Claude Code skills and project documents are not app code:
    ".claude/**",
    ".agents/**",
    "docs/**",
  ]),
```

## Step 8 — next.config.ts: redirects, security headers, image cache

`next.config.ts` — existing (as create-next-app 16.5.0 writes it):

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
```

New: the whole of `docs/setup/next.config.ts.txt`. It keeps every option above and adds the image settings (AVIF/WebP, 31-day cache), the old-site redirects and the security headers. If your file matches the "existing" block exactly:

```bash
cp docs/setup/next.config.ts.txt next.config.ts
```

If it differs (a newer Next.js version), keep your file and copy in only three things from `docs/setup/next.config.ts.txt`: the block from `const to =` to the end of `securityHeaders` above `const nextConfig`, and inside it the `images` block and the `redirects()` and `headers()` functions. `cacheComponents: true` and `partialPrefetching: true` must both stay on.

Check:

```bash
npm run lint
npm run typecheck
npm run build
npm run dev
```

Open http://localhost:3000/taxprep.php: it must land on `/services/tax` (a 404 page for now, since the page is not built yet).

**Since Phase 6** the security headers and the public CSP live in `src/lib/security/headers.ts` (`X-Frame-Options: DENY`, not the `SAMEORIGIN` of the starter file), and `next.config.ts` reads them from there; `docs/setup/next.config.ts.txt` is the starting point only (`06-SECURITY.md`).

## Step 9 — Git and GitHub

```bash
git init -b main
git add -A
git status          # .env.local must NOT be in the list
git commit -m "chore: Next.js scaffold, content, docs, CI"
gh auth login
gh repo create FIRM-ORG/shafiq-hasan-cpa-website --private --source=. --remote=origin --push
```

Where the repository is now (2026-12-16): `https://github.com/shcpausa/shafiq-hasan-cpa-pllc`, in the firm's **personal** GitHub account shcpausa, transferred there by the owner. Not an organization: Vercel's Hobby plan does not deploy a private repository owned by an organization. The organization Shafiq-Hasan-PLLC exists and stays empty; never create a repository of this name there or under the first owner's account, or GitHub's redirects from the old address break. The developer is a collaborator. Once the repository is private, Vercel (Hobby) deploys only commits authored by shcpausa (`docs/runbooks/launch.md` B7).

Then, once in every clone, turn on the committed secret-scanning git hook (`.githooks/pre-commit`, `06-SECURITY.md` → "Secrets"). It runs the same scanner as the Claude Code hook on every commit, from any tool or worktree, and needs Python (`python3`, `python` or `py`):

```bash
git config core.hooksPath .githooks
```

Set in the developer's clone on 2026-12-10.

On GitHub, under Settings → Code security: secret scanning, push protection, Dependabot alerts and Dependabot security updates on (done for this repository on 2026-12-10).

## Step 10 — Supabase

Create the project in the dashboard first, then (since 2026-12-16 the project is in the firm's organization "shcpausa's Org", Free plan; the project ref, its address and the keys did not change with the transfer):

```bash
npx supabase login
npx supabase init
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase migration new init_leads
cp docs/database/init_leads.sql supabase/migrations/*_init_leads.sql
npx supabase db push
npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts
```

In the Supabase dashboard: Authentication → public sign-up **off**; MFA (TOTP) **on**; invite staff by email, then add each one to `public.staff` (full settings: "Admin: Supabase settings and owner steps" below). Copy the project URL, publishable key and secret key into `.env.local`.

## Step 11 — Vercel

```bash
npx vercel login
npx vercel link
```

In the Vercel dashboard add every variable of `.env.example` for Production and Preview, except the form secrets: those are set in Production only (see "Forms: keys and accounts" below). Keep `CONTENT_MODE=preview` in both until launch day. Do not run `vercel env pull`.

Plan (owner, 2026-12-16): the project is in the firm's team **shcpausa-2077** on the **Hobby** plan, and stays on Hobby at launch. Vercel's Fair Use Guidelines require Pro for commercial use; the owner knows it, and the fallback is one month of Pro (`10-OPEN-ITEMS.md`). The domain, the environment variables, the firewall rule and the Git link came with the transfer; the cron job is registered again by the next production deployment (check: `docs/runbooks/launch.md` B2).

Phase 6 settings (done 2026-12-10):

- **Vercel Toolbar off** (Project → Settings → General → Vercel Toolbar): the public CSP blocks its scripts.
- **Firewall rule "POST limit per IP"** (every POST, 20 per 60 seconds per IP; `06-SECURITY.md` → "Rate limit"): published in **log mode**. Switch it to 429 after one or two days of logs (open: `09-LAUNCH-CHECKLIST.md`).
- **Supabase read check:** reading `leads`, `audit_log` and `staff` with the publishable key returns 401.

## Forms: keys and accounts (set up 2026-12-09)

Set up for the Phase 4 live test, which passed on 2026-12-09 from https://dev.shafiqhasancpa.com.

- **Where the real keys live:**
  - The real Turnstile and Resend keys are set only in Vercel's **Production** environment.
  - `SUPABASE_SECRET_KEY` is also in **Production** only.
  - None of them is in Preview or in `.env.local`.
- **Local work** uses Cloudflare's Turnstile testing pair in `.env.local` (sitekey `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`), because `localhost` is not in the widget's hostname list. Since Phase 6 the server accepts a token only from the three hostnames below and for the form's own action, and the testing keys answer `example.com` with no action, so a form sent locally against the real Cloudflare is refused ("We could not confirm…"). That is intended: local and CI tests use the stand-in (`tests/e2e/stubs/`), and the live test on the dev domain proves the real keys.
- **Cloudflare Turnstile:**
  - one widget, mode **Managed**;
  - hostnames: `shafiqhasancpa.com`, `www.shafiqhasancpa.com` and `dev.shafiqhasancpa.com` until 2026-12-16 (the first two set on 2026-12-09, `www` on 2026-12-10).
  - **Since 2026-12-16** (reported by the owner): a new widget **"Lead forms"** in the firm's Cloudflare account, mode Managed, hostnames `shcpausa.com`, `www.shcpausa.com` and `dev.shafiqhasancpa.com`, exactly the three hostnames the server accepts (`TURNSTILE_HOSTNAMES` in `src/lib/forms/turnstile.ts`), its keys in Vercel Production. The live test (one form on dev.shafiqhasancpa.com) is still to be confirmed.
- **Live test with the hostname and action check (2026-12-10):** all three forms sent from https://dev.shafiqhasancpa.com passed after Phase 6 was merged.
- **Resend:**
  - Sending domain: `notify.shafiqhasancpa.com`, verified through GoDaddy DNS with the records `resend._domainkey.notify`, `rsend.notify` and `send.notify`.
  - Receiving off; open and click tracking off.
  - The API key has **sending access for that domain only**.
  - `LEADS_FROM_EMAIL` is `Shafiq Hasan CPA Website <website@notify.shafiqhasancpa.com>`.
  - Resend's suggested `_dmarc` record was **not** added; see `09-LAUNCH-CHECKLIST.md`.
- **Accounts (2026-12-16):** the firm's account is an Admin of the Resend team, renamed "Shafiq Hasan CPA"; the sending domain and both API keys are unchanged; the developer leaves the team after launch. Turnstile is in the firm's Cloudflare account (above).
- **Still to do before launch:** `LEADS_NOTIFY_EMAIL` is still the developer's address during testing (`09-LAUNCH-CHECKLIST.md`). Moving the sending domain to shcpausa.com is open (`10-OPEN-ITEMS.md`).

## Admin: Supabase settings and owner steps (Phase 5)

The owner does these, in this order. Claude never runs a command against the remote database or changes the dashboard. Placeholders are in CAPITALS.

### 1. Supabase settings

- **Authentication → Sign In / Providers:**
  - "Allow new users to sign up": **off**.
  - "Allow anonymous sign-ins": **off**.
  - Email provider: **on**; "Confirm email": **on**.
  - "Enable magic links and email OTP": **off**. Staff sign in only with a password and the 6-digit authenticator code; the invite and reset links still work with it off (checked 2026-12-10).
  - Email OTP expiration: **3600** seconds, so an invite or reset link expires after 1 hour.
  - Minimum password length: **12**. Password requirements: **lowercase, uppercase letters, digits and symbols**.
- **Authentication → Multi-Factor:** TOTP (App Authenticator) **Enabled**. Phone: **off**.
- **Project Settings → JWT Keys:** the current signing key must be **ECC (P-256)**, so `getClaims()` checks tokens locally. If it is still the legacy HS256 secret, stop and tell the developer.
- **Authentication → URL Configuration:**
  - Site URL: `https://dev.shafiqhasancpa.com` until the new domain answers; then `https://www.shcpausa.com`, the site's address in `site.domain` (owner decision of 2026-12-16; `docs/runbooks/launch.md` B6, before launch day).
  - Redirect URLs: `https://dev.shafiqhasancpa.com/admin/**` (until dev's future is decided); add `https://www.shcpausa.com/admin/**` and remove `https://shafiqhasancpa.com/admin/**` at B6 (the old domain never serves the admin).
- **Authentication → Emails → Templates** (after the SMTP step below; a Free project on the built-in email cannot edit templates):
  - **Invite user**, subject `You're invited to the Shafiq Hasan CPA staff admin`, body:
    ```html
    <p>You have been invited to the staff admin of the Shafiq Hasan CPA P.L.L.C. website.</p>
    <p><a href="{{ .SiteURL }}/admin/auth/confirm?token_hash={{ .TokenHash }}&type=invite">Accept the invitation and choose a password</a></p>
    <p>The link works once. If you did not expect this email, you can ignore it.</p>
    ```
  - **Reset password**, subject `Reset your staff admin password`, body:
    ```html
    <p>Someone asked to reset the password of your Shafiq Hasan CPA staff admin account.</p>
    <p><a href="{{ .SiteURL }}/admin/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
    <p>The link works once. If you did not ask for this, you can ignore this email; your password stays the same.</p>
    ```
  - The email wording waits for the firm's review, like the admin's screen text (`content/admin.json`). The firm's name in the invitation is written "Shafiq Hasan CPA P.L.L.C." since 2026-12-15 (D1); if the template was already pasted into Supabase, paste it again.
- **With Pro (waiting for the owner's decision, 2026-12-16; the project is on the Free plan): Authentication → Sessions:** "Time-box user sessions" **8 hours** (owner decision D5; the site and the database already enforce it), "Inactivity timeout" **1 hour**.

### 2. The second Turnstile widget (owner decision D2)

- Cloudflare → Turnstile → Add widget: name `Staff sign-in`, mode **Managed**, hostnames `shafiqhasancpa.com`, `www.shafiqhasancpa.com` and `dev.shafiqhasancpa.com` (`www` added 2026-12-10). **Since 2026-12-16** (reported by the owner): a new `Staff sign-in` widget in the firm's Cloudflare account, mode Managed, hostnames `shcpausa.com`, `www.shcpausa.com` and `dev.shafiqhasancpa.com`, its secret in Supabase and its sitekey in Vercel. The live test (one staff sign-in on dev.shafiqhasancpa.com) is still to be confirmed.
- Supabase → **Authentication → Attack Protection** → "Enable Captcha protection": **on**, provider **Cloudflare Turnstile**, secret key = **this widget's secret** (not the lead forms' widget).
- Vercel → Production (and Preview, if staff will use Preview): `NEXT_PUBLIC_TURNSTILE_ADMIN_SITE_KEY` = this widget's **sitekey**. Then redeploy.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is already set in Vercel.

### 3. Resend SMTP for Supabase (owner decision D1)

- Resend → API Keys → Create: name `Supabase Auth`, permission **Sending access**, domain **`notify.shafiqhasancpa.com` only**.
- Supabase → **Authentication → Emails → SMTP Settings** → "Enable custom SMTP": **on**:
  - Sender email `auth@notify.shafiqhasancpa.com`, sender name `Shafiq Hasan CPA`.
  - Host `smtp.resend.com`, port `465`, username `resend`, password = the new API key.
  - Minimum interval per user: keep **60 seconds**.
- Then set the two email templates (step 1).

### 4. The migration (after the pull request is approved, before it is merged)

```bash
npx supabase db push --remote --dry-run   # must list only 20261209084355_admin_access.sql
npx supabase db push --remote
```

If it stops halfway, see "If the migration fails halfway" in the pull request (it runs in one transaction: nothing is left half done).

### 5. The test form

Send one Contact form on `https://dev.shafiqhasancpa.com`. The email must arrive and the row must be in `leads` (Table Editor). This proves `submitLead` still stores leads after the migration took `select` away from `service_role`.

### 6. Merge the pull request

### 7. The first staff member

- Supabase → **Authentication → Users → Invite user** → `STAFF@EXAMPLE.COM`.
- Then, in the **SQL Editor**:
  ```sql
  insert into public.staff (user_id, full_name)
  select id, 'FULL NAME' from auth.users where email = 'STAFF@EXAMPLE.COM';
  ```
- The staff member opens the email, presses the button, chooses a password, scans the QR code with an authenticator app, enters the code and sees the leads. Then check `audit_log` for their `view_list` row.
- A lost phone: `docs/runbooks/lost-phone.md`.

## Step 12 — Start Claude Code

```bash
claude
```

Check `/mcp` shows Playwright, then give the first task:

```text
Read CLAUDE.md, AGENTS.md, DESIGN.md and everything in docs/ numbered 00 to 07. docs/00-PERFORMANCE.md is priority 1.
Do Phase 0 of docs/07-BUILD-PLAN.md, the part after setup:
1. src/lib/content/: typed loader (static JSON imports) + Zod schemas for content/site.json and every file in content/pages, with the resolve / hide rules of docs/03-CONTENT.md in one shared module.
2. scripts/check-content.ts exactly as docs/03-CONTENT.md describes, plus the npm scripts "content:check" and "prebuild".
3. src/app/(site)/layout.tsx with ensureStatic = "navigation"; move the home page into (site).
4. Lighthouse CI in .github/workflows/ci.yml with the budget of docs/00-PERFORMANCE.md §4.
5. Unit tests for the resolve / hide rules and the gate.
Step 1 is plan only: show me the files you will create and the schema for each section type, then wait for my approval. Do not build any page yet.
```
