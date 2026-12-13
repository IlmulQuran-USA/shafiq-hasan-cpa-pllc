# Project documents

Everything Claude Code and a developer need to build this site. `CLAUDE.md` and `DESIGN.md` sit in the project root because the tools read them from there; everything else is here.

| File | What it holds |
|---|---|
| `00-PERFORMANCE.md` | **Priority 1.** Speed and caching rules, the performance budget, how it is enforced |
| `01-PROJECT.md` | Goal, scope, confirmed business facts with their source, owner decisions |
| `02-SITE-STRUCTURE.md` | Routes, navigation, sections per page, the three forms, SEO, old-URL redirects |
| `03-CONTENT.md` | How the content files work, the `{{TODO}}` and review rules, the launch gate |
| `04-ARCHITECTURE.md` | Stack, folder structure, how a form submission flows, environment variables |
| `05-DATABASE.md` | Tables, row-level security, how to change the schema |
| `06-SECURITY.md` | Security rules and the pre-launch security checks |
| `07-BUILD-PLAN.md` | Phases 0–10, each with a "done" condition |
| `08-SETUP.md` | One-time setup commands, from an empty folder to a running project |
| `09-LAUNCH-CHECKLIST.md` | Before launch, launch day, after launch |
| `10-OPEN-ITEMS.md` | Information and decisions still missing |
| `database/init_leads.sql` | First database migration |
| `setup/` | `install-skills.sh`, `next.config.ts.txt` |
| `firm/` | Documents for the firm, in plain English: `admin-guide.md` (the staff admin, screen by screen), `open-questions.md` (what the firm still has to answer, and where each answer goes), `third-party-services.md` (facts for the Privacy Policy's "Third-party services" paragraph) |
| `handoff/` | The firm's original package: structure notes, checklists, image rules, wireframes, design briefs. Reference only |
| `old-site/` | Text record of the old live site (captured 2026-12-07). Reference only, never copy from it |

Order of authority when two documents disagree: see `CLAUDE.md` §1.
