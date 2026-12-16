# ScoutReach

Finds companies likely to hire soon, shows who to contact, and tracks outreach, so you can reach a hiring manager before a role is crowded on the aggregators. Built from the ScoutReach PRD.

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
| `/` | Landing page for visitors: what ScoutReach is built to do (marked as an early build), an animated radar that turns public signals into a lead, a clickable hiring timeline, how it works, and links to the demo and the code. |
| `/today` (app home) | Leads and what to do next on one page. Left: the date, when ScoutReach last checked for leads with Check now (and where leads come from), then every lead to review, grouped Strong fit and Good fit with weaker matches behind a button. Each lead shows its best role, one line of basics and why now, "Why this fit" on request, and Save or Skip; saving moves it to Outreach. Tabs (To review, Skipped, Older), search, filters, and an "Add a lead" menu (I applied somewhere, watch a company's job board, add a company by hand). Right: To do (notes with no reply, and saved or applied-to companies nobody has heard from after 3 days) and Recent activity, each row opening the company or Outreach. |
| `/leads` | Redirects to `/today`, where leads now live. |
| `/companies/[id]` | One company: signals, matching roles with other and closed roles folded away, the job board, who to contact (LinkedIn searches by title), contacts, outreach composer, tracker, history, Form D principals, and research. |
| `/outreach` | The tracker: saved companies with status and last update (the latest save, application, status change, message or reply). CSV export. |
| `/templates` | Template editor and library, previewed with a tracked company's real data. |
| `/settings/profile` | Titles, seniority, never-show words, who hires for your roles, industries, geography, stage, salary. |
| `/about` | Redirects to `/`. |
| `/feedback` | Owner only: notes left with the Feedback button (bottom right of every page). Mark them done, or copy the open ones as text to paste into a chat with Claude. |

Old addresses redirect: `/` → Today, `/signals` and `/form-d` → Leads, `/opportunities/[id]` → that company's page.

## How it works

**Companies first.** `Company` is the center; every source merges into it by normalized name (`lib/companies.ts`: lower case, no legal suffixes or punctuation) or domain, so a company appears once however many sources flag it.

**Signals** (`Signal`, keyed by source URL so reruns never duplicate) are the evidence a company may hire. Each shows its source date and the date ScoutReach found it. `Company.discoveredVia` records how a company first arrived (`formd`, `hn`, `news`, `watchlist`, `manual`).

- `formd`: a new SEC Form D filing ("Recently funded"). `lib/formd/` scans filings; funds, banks, and investment vehicles are filtered out by industry and name (`lib/formd/filters.ts`). Each filing becomes a company, a signal, and its executive officers as contacts.
- `board_posting`: a role on the company's job board (Greenhouse, Lever, Ashby, Workable, SmartRecruiters; `lib/collectors/boards.ts`). Every posting is stored; `matches` says whether it fits the profile, and roles that leave the board get `closedAt`. Boards are found from links on the company's own site first, then by name, and a name-only guess is labeled until confirmed.
- `hn_hiring`: a post in the monthly Hacker News "Who is hiring?" thread whose roles fit the profile (`lib/collectors/hn.ts`). Board links in the post set the company's board.
- `funding` and `leadership`: Google News RSS headlines about new rounds and new leaders (`lib/collectors/news.ts`). Leadership news only counts when the new leader is someone who hires for your functions, or a founder/CEO.

A funded company with no roles yet stays in the list labeled "No roles yet", with a "Congratulate and ask about hiring" template for reaching out early. A lead with no matching role and nothing new for 45 days is archived out of the default views.

**Title matching** (`lib/titles.ts`) expands abbreviations (PM, TPM, Sr., SWE…), knows close synonyms, rejects lookalikes (Product Marketing Manager isn't Product Manager), filters by seniority level, and drops titles with your never-show words. Internships are always left out.

**Who to contact** comes from an editable map of function → hiring titles (e.g. product management → VP of Product, Head of Product…), plus founders. It drives the company page's LinkedIn searches, Today's "find someone" links, and which leadership headlines count.

**Triage** lives on the company's single `Opportunity` row: saving sets `savedAt` and freezes a snapshot (profile name, role, location type and location, stage, salary if posted, and the score with its reasons), so later profile changes never rewrite a saved lead. Skipping keeps the reason, and Restore undoes it. Changing a status by hand stamps `statusChangedAt` and adds an `Activity` row, which Today's activity list reads.

**Contacts** come from Form D executives (emails guessed as first name at the company's domain) or are added by hand (emails you type are marked verified). The domain check looks up mail (MX) records first; without them, no email is guessed. Each contact links to a LinkedIn people search, and can hold a profile URL you paste in. The app never fetches LinkedIn.

**Outreach**: the composer fills a template's `{{company}}`, `{{role}}`, `{{contact}}` (first name), and `{{signal}}` (e.g. "your recent $12M raise" or "the Senior PM opening"), then copies it or opens a draft in your mail app. One click logs it: an `OutreachRecord`, the tracker moved to "Outreach sent", and a follow-up date (7 days by default). "Got a reply" moves it to "Response received".

## Scoring

`lib/scoring.ts` is a pure function returning `{ score, reasons }`. It sorts leads and never hides one.

| Factor | Points | Notes |
| --- | --- | --- |
| Title | 4 | An open role matches one of the profile's titles (see title matching above) |
| Stage | 2 | The company's stage is one the profile targets. Form D stage is estimated from raise size (under $5M Seed, $5M–$20M Series A, larger Series B+) and labeled "(est.)" |
| Location | 4 | The company or the role's location matches a profile geography, or is remote when the profile is open to remote |
| Skip nudge | −1 | After 3 or more skips for the same reason (location, stage, role), leads that miss on that factor drop a point |

Every factor adds a reason, including misses. Industry is shown as a reason but doesn't score. Badges: Strong 8–10, Good 6–7, Fair 4–5, Weak under 4. Unsaved leads are scored live; saved leads keep their score from when they were saved.

## Collectors and scheduling

`lib/collectors/run.ts` runs every source, logging a `CollectorRun` each. A source that fails 3 runs in a row is flagged under Sources on Today. Runs stop before Vercel's time limit; work not reached goes first next time.

1. **Form D** scan of new SEC filings.
2. **Discovery** (`lib/collectors/discover.ts`): Hacker News, funding and leadership news, then a job board lookup for new companies that haven't been checked (newest first).
3. **Watched boards**: every company with a known board that you haven't skipped, plus saved companies, read once a day.

- Daily: `vercel.json` calls `GET /api/cron/collect` at 13:00 UTC with `CRON_SECRET`, then rebuilds the demo.
- On demand: "Check now" on Today runs discovery and watched boards; "Run now" under Sources runs everything (both owner only). `npm run formd:scan` runs the SEC scan alone.
- Saving a lead, watching a company, or recording an application looks for its domain and board right away.

**Polite fetching** (`lib/collectors/fetch.ts`): every outside request identifies itself (`ScoutReach/1.0 (personal job search tool; reads public job board APIs)`), times out after 8 seconds, and waits 400 ms between requests to the same host. Only public endpoints are read: the job boards' public posting APIs, Hacker News's API, Google News RSS, and companies' own careers pages. LinkedIn is never fetched; the app only builds search links you open yourself.

SEC requires a declared User-Agent: set `SEC_USER_AGENT="Your Name you@example.com"`.

## Owner and demo

- **Owner** (signed in with `APP_PASSWORD`): your real data, everything editable.
- **Visitors**: an interactive demo with fictional sample companies (`.example` domains) plus the real companies ScoutReach found on its own (Form D, Hacker News, news) and their public signals. Rebuilt every 60 minutes and after each daily run. Nothing the owner chose is copied: no saved or skipped leads, companies added, watched or applied to, notes, added contacts, research, or job boards on triaged companies.

The two live in separate Postgres schemas (`public` and `demo`), and every query names its schema. Request handlers get their database from `getDb()` in `lib/session.ts`, so a visitor's request has no path to the owner's tables. Sign-in locks for 15 minutes after 10 wrong passwords; visitors can't run collectors; anyone can send a note with the Feedback button (up to 2,000 characters, 30 notes an hour from visitors), but only the owner can read them (and anyone on a Vercel preview); the demo caps new companies and outside lookups per hour; and with no `APP_PASSWORD` in production, everyone gets the demo.

## Deploying (Vercel + Postgres)

1. Import the GitHub repo at vercel.com/new.
2. In **Storage**, add a Postgres database (Prisma Postgres or Neon). It must provide a direct `postgres://` URL as `DATABASE_URL` (or `POSTGRES_URL`).
3. In **Settings → Environment Variables**, add `APP_PASSWORD`, `CRON_SECRET` (any long random string), and `SEC_USER_AGENT`.
4. Deploy. `vercel-build` applies migrations to both schemas, then builds.
5. Optional, once: copy the old local SQLite data with `DATABASE_URL="postgres://..." npm run db:import`.

## Migrations

`20261015120000_scoutreach_phase1` is hand-written: it moves existing data into the company model (opportunities → companies + tracker rows, typed contacts → contacts, research → companies, filings → companies, signals, and executive contacts, templates → `{{field}}` tokens) before dropping old columns, and it is safe to run in either schema. Back up a database before applying it.

`20261209120000_lead_finding` adds Hacker News signals, how each company was found, careers pages, closed roles, follow-ups after applying, and the profile's seniority, never-show words and who-hires map. It backfills `discoveredVia` and adds the "Note after applying" template. Back up the hosted database before deploying it.

For schema changes: edit `prisma/schema.prisma`, run `npx prisma migrate dev --name <change>` and `npx prisma generate`, then `PRISMA_SCHEMA=demo npx prisma migrate deploy` for the demo schema. A running dev server must be restarted after `prisma generate`.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/today` | Best new leads, last check time, reminders, the week's activity and numbers |
| GET | `/api/leads` | Every lead as a compact row, with skip nudges and the last discovery time |
| POST | `/api/discover` | Check now: discovery plus watched boards (owner) |
| POST | `/api/watchlist` | `{ input }`: a careers page, board link, or company name to watch |
| POST | `/api/applied` | `{ jobUrl, preview: true }` reads a job link; without `preview`, records the application and sets a follow-up |
| POST | `/api/companies` | Add a company by hand (saved to the tracker) |
| GET / PATCH | `/api/companies/[id]` | Company page data / edit domain, location, stage, remote, board, news query |
| POST | `/api/companies/[id]/triage` | `{ action: save \| skip \| restore }` |
| POST | `/api/companies/[id]/board` | Find or check the job board now |
| POST | `/api/companies/[id]/research` | Fetch funding, news, and hiring research |
| POST | `/api/companies/[id]/contacts` | Add a contact |
| PATCH / DELETE | `/api/contacts/[id]` | Edit or remove a contact |
| GET | `/api/opportunities` | The tracker |
| PATCH | `/api/opportunities/[id]` | Status, role, job URL, notes, `followUpDays` |
| GET / POST | `/api/outreach` | Outreach log / log a message |
| PATCH / DELETE | `/api/outreach/[id]` | Mark a reply, change the follow-up |
| GET / POST | `/api/templates` | List / create templates |
| PATCH / DELETE | `/api/templates/[id]` | Edit / delete a template |
| GET | `/api/export` | CSV of every tracked lead and outreach row |
| GET / POST | `/api/collectors` | Source health / run collectors now (owner) |
| GET | `/api/cron/collect` | Daily scheduled run (needs `CRON_SECRET`) |
| GET / POST | `/api/feedback` | Owner's feedback notes: list / save one |
| PATCH / DELETE | `/api/feedback/[id]` | Mark a note done or open (`done`), delete it |
| GET / POST | `/api/search-profile` | Read / save the search profile |
| POST | `/api/auth/login`, `/api/auth/logout`; GET `/api/auth/session` | Owner sign-in |

## Not built yet

Multiple saved profiles, accounts for other job seekers, Gmail reply tracking, a daily digest email, bulk actions, and contact verification beyond the domain check.
