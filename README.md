# ScoutReach

Finds companies likely to hire soon, shows who to contact, and tracks outreach, so you can reach a hiring manager before a role is crowded on the aggregators. Built from the ScoutReach PRD; this is phase 1.

Stack: Next.js 16 (App Router, TypeScript), Tailwind CSS v4, shadcn/ui (Base UI), React Query, Prisma 7 + Postgres.

## Setup (local)

```bash
npm install          # also runs `prisma generate`
cp .env.example .env # then set SEC_USER_AGENT
npm run db:local     # starts a local Postgres (Prisma dev server) in the background
npm run db:setup     # creates the tables in both schemas and seeds starter templates
npm run dev          # http://localhost:3000
```

With no `APP_PASSWORD` set, local development skips sign-in and shows your own data.

## Screens

| Route | What it's for |
| --- | --- |
| `/today` (home) | Leads found since your last visit, and new signals at companies you track. Follow-ups due arrive in phase 2. |
| `/signals` | The feed: every company with a signal, ranked by fit. Save, skip (with a reason), or snooze each one. Snoozed and skipped views, source health, and generated Google searches. |
| `/companies/[id]` | One company: signals, open roles and its job board, contacts, outreach composer, tracker details, outreach history, Form D principals, and research. |
| `/outreach` | The tracker (saved companies, with the profile each came from) and every message sent. CSV export. |
| `/templates` | Template editor and library, previewed with a tracked company's real data. |
| `/settings/profile` | Search profile and custom searches. |

Old addresses redirect: `/` → Today, `/form-d` → Signals, `/opportunities/[id]` → that company's page.

## How it works

**Companies first.** `Company` is the center; every source merges into it by normalized name (`lib/companies.ts`: lower case, no legal suffixes or punctuation) or domain, so a company appears once however many sources flag it.

**Signals** (`Signal`, keyed by source URL so reruns never duplicate) are the evidence a company may hire. Each shows its source date and the date ScoutReach found it.

- `formd`: a new SEC Form D filing ("Recently funded"). The existing scanner (`lib/formd/`) still does the work; `linkFormDLead` folds each filing into a company, a signal, and its executive officers as contacts.
- `board_posting`: a role on the company's job board that matches one of the profile's titles. Checked daily for every saved company across Greenhouse, Lever, Ashby, Workable, and SmartRecruiters (`lib/collectors/boards.ts`). A board found by company name is labeled a guess until you confirm it on the company page.
- `funding` and `leadership` exist in the schema for phase 2's news collectors.

A funded company with no matching roles stays in the feed labeled "No roles yet", with a "Congratulate and ask about hiring" template for reaching out early.

**Triage** lives on the company's single `Opportunity` row: saving sets `savedAt` and freezes a snapshot (profile name, role, location type and location, stage, salary if posted, and the score with its reasons), so later profile changes never rewrite a saved lead. Skipping keeps the reason; snoozing hides a lead until a date. Restore undoes either.

**Contacts** come from Form D executives (emails guessed as first name at the company's domain) or are added by hand (emails you type are marked verified). The domain check looks up mail (MX) records first; without them, no email is guessed. Each contact links to a LinkedIn people search, and can hold a profile URL you paste in. The app never fetches LinkedIn.

**Outreach**: the composer fills a template's `{{company}}`, `{{role}}`, `{{contact}}` (first name), and `{{signal}}` (e.g. "your recent $12M raise" or "the Senior PM opening"), then copies it or opens a draft in your mail app. One click logs it: an `OutreachRecord`, the tracker moved to "Outreach sent", and a follow-up date (7 days by default). "Got a reply" moves it to "Response received".

## Scoring

`lib/scoring.ts` is a pure function returning `{ score, reasons }`. It sorts leads and never hides one.

| Factor | Points | Notes |
| --- | --- | --- |
| Title | 4 | A known role contains one of the profile's titles ("PM", "TPM", "Sr." are expanded first) |
| Stage | 2 | The company's stage is one the profile targets. Form D stage is estimated from raise size (under $5M Seed, $5M–$20M Series A, larger Series B+) and labeled "(est.)" |
| Location | 4 | Matches a profile geography, or is remote when the profile is open to remote |

Every factor adds a reason, including misses ("No open roles found yet"), so each score has at least three. Industry is shown as a reason but doesn't score, because sources only give a rough industry. Badges: Hot 8–10, Warm 5–7, Cold under 5. Unsaved leads are scored live; saved leads keep their score from when they were saved.

## Collectors and scheduling

`lib/collectors/run.ts` runs the Form D scan and the board checks, logging a `CollectorRun` per source. A source that fails 3 runs in a row is flagged on the Signals page. Runs stop before Vercel's time limit; boards not reached are checked first next time. Filings left without a company by an interrupted run are linked at the start of the next one.

- Daily: `vercel.json` calls `GET /api/cron/collect` at 13:00 UTC (9am Eastern in summer) with `CRON_SECRET`, then rebuilds the demo.
- On demand: "Run now" on the Signals page (owner only), or `npm run formd:scan` for the SEC scan alone.
- Saving a lead looks for its domain and job board right away, after the response is sent.

SEC requires a declared User-Agent: set `SEC_USER_AGENT="Your Name you@example.com"`.

## Owner and demo

- **Owner** (signed in with `APP_PASSWORD`): your real data, everything editable.
- **Visitors**: an interactive demo with fictional sample companies (`.example` domains) plus the real, public Form D companies. Rebuilt every 60 minutes and after each daily run; nothing the owner saved, noted, or added is copied.

The two live in separate Postgres schemas (`public` and `demo`), and every query names its schema. Request handlers get their database from `getDb()` in `lib/session.ts`, so a visitor's request has no path to the owner's tables. Sign-in locks for 15 minutes after 10 wrong passwords; visitors can't run collectors; the demo caps new companies and outside lookups per hour; and with no `APP_PASSWORD` in production, everyone gets the demo.

## Deploying (Vercel + Postgres)

1. Import the GitHub repo at vercel.com/new.
2. In **Storage**, add a Postgres database (Prisma Postgres or Neon). It must provide a direct `postgres://` URL as `DATABASE_URL` (or `POSTGRES_URL`).
3. In **Settings → Environment Variables**, add `APP_PASSWORD`, `CRON_SECRET` (any long random string), and `SEC_USER_AGENT`.
4. Deploy. `vercel-build` applies migrations to both schemas, then builds.
5. Optional, once: copy the old local SQLite data with `DATABASE_URL="postgres://..." npm run db:import`.

## Migrations

`20261015120000_scoutreach_phase1` is hand-written: it moves existing data into the company model (opportunities → companies + tracker rows, typed contacts → contacts, research → companies, filings → companies, signals, and executive contacts, templates → `{{field}}` tokens) before dropping old columns, and it is safe to run in either schema. Back up a database before applying it.

For schema changes: edit `prisma/schema.prisma`, run `npx prisma migrate dev --name <change>` and `npx prisma generate`, then `PRISMA_SCHEMA=demo npx prisma migrate deploy` for the demo schema. A running dev server must be restarted after `prisma generate`.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/today` | New leads since the last visit, and new signals at tracked companies |
| GET | `/api/signals?view=new\|snoozed\|skipped` | The feed, ranked by fit |
| POST | `/api/companies` | Add a company by hand (saved to the tracker) |
| GET / PATCH | `/api/companies/[id]` | Company page data / edit domain, location, stage, remote, board, news query |
| POST | `/api/companies/[id]/triage` | `{ action: save \| skip \| snooze \| restore }` |
| POST | `/api/companies/[id]/board` | Find or check the job board now |
| POST | `/api/companies/[id]/research` | Fetch funding, news, and hiring research |
| POST | `/api/companies/[id]/contacts` | Add a contact |
| PATCH / DELETE | `/api/contacts/[id]` | Edit or remove a contact |
| GET | `/api/opportunities` | The tracker |
| PATCH | `/api/opportunities/[id]` | Status, role, job URL, notes |
| GET / POST | `/api/outreach` | Outreach log / log a message |
| PATCH / DELETE | `/api/outreach/[id]` | Mark a reply, change the follow-up |
| GET / POST | `/api/templates` | List / create templates |
| PATCH / DELETE | `/api/templates/[id]` | Edit / delete a template |
| GET | `/api/export` | CSV of every tracked lead and outreach row |
| GET / POST | `/api/collectors` | Source health / run collectors now (owner) |
| GET | `/api/cron/collect` | Daily scheduled run (needs `CRON_SECRET`) |
| GET / POST | `/api/search-profile` | Read / save the search profile |
| GET | `/api/search-profile/generated-dorks` | Google searches built from the profile |
| POST | `/api/auth/login`, `/api/auth/logout`; GET `/api/auth/session` | Owner sign-in |

## Not in phase 1

Follow-ups due on Today, leadership and funding news signals, multiple saved profiles and per-session profile tweaks, Gmail reply tracking, a daily digest email, bulk actions, and contact verification beyond the domain check.
