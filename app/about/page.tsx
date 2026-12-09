import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About ScoutReach",
  description: "Why I built ScoutReach, how it finds companies likely to hire, and the decisions behind it.",
};

const SOURCES = [
  {
    name: "SEC Form D filings",
    text: "Companies that just raised money often hire next. Each new filing becomes a lead, with the executives it names as people to contact. Funds, banks and investment vehicles are filtered out.",
  },
  {
    name: "Company job boards",
    text: "Greenhouse, Lever, Ashby, Workable and SmartRecruiters all publish open roles through public APIs. New companies are checked automatically, and boards I watch are read every day.",
  },
  {
    name: "Hacker News “Who is hiring?”",
    text: "Each month's thread is read and each post matched against my titles. Links in a post lead straight to the company's board.",
  },
  {
    name: "Funding and leadership news",
    text: "Headlines about new rounds and new product or engineering leaders. A new VP of Product often means new PM roles a few weeks later.",
  },
  {
    name: "My own list",
    text: "Paste a careers page, a board link or just a name, and ScoutReach finds the board and watches it.",
  },
];

const DECISIONS = [
  {
    title: "Companies, not job posts",
    text: "Everything merges into one row per company, so a company that raised money, posted on Hacker News and has two matching roles shows up once, with its best role and the reason it's worth a look now.",
  },
  {
    title: "Reach a person before the role is crowded",
    text: "Each company page suggests who usually hires for the role, from a list I can edit, with a LinkedIn people search for each title. Templates fill in the company, role, contact and the signal that made it timely.",
  },
  {
    title: "A short daily list with an end",
    text: "Today shows the three best new leads, the people I haven't written to yet at companies I saved, and follow-ups that are due. When all three are empty, it says I'm done.",
  },
  {
    title: "Titles that match the way people write them",
    text: "“Sr. PM” matches Product Manager, “Product Marketing Manager” doesn't, and roles below or above the levels I want are set aside. Roles that don't fit stay on the company page, folded away.",
  },
  {
    title: "Scores that explain themselves",
    text: "A lead's score comes from title, location and stage, and every point shows its reason. Leads I keep skipping for the same reason rank a little lower over time.",
  },
  {
    title: "No search service, and polite reading",
    text: "Instead of scraping Google, ScoutReach reads public APIs and pages directly, with a clear user agent, short timeouts and a pause between requests to the same site.",
  },
];

export default function AboutPage() {
  return (
    <article className="mx-auto grid max-w-3xl gap-10">
      <header className="grid gap-3">
        <p className="text-sm font-medium text-muted-foreground">Case study</p>
        <h1 className="text-3xl font-semibold tracking-tight">ScoutReach</h1>
        <p className="text-lg text-muted-foreground">
          A tool I built for my own job search: it finds companies likely to hire soon, tells me who to reach, and
          keeps my follow-ups from slipping.
        </p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/today" className="rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground">
            Try the demo
          </Link>
          <a
            href="https://github.com/brigidrose/job-search-tool"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md border px-3 py-1.5 font-medium hover:bg-muted"
          >
            See the code
          </a>
        </div>
      </header>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">The problem</h2>
        <p>
          By the time a role reaches the big job sites, hundreds of people have applied. The better moment is
          earlier: right after a company raises money, hires a new leader, or opens its first role on its own job
          board. Those signals are public, but they&apos;re scattered across filings, news, forums and dozens of
          company careers pages, and checking them by hand every day doesn&apos;t last.
        </p>
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-semibold">Where leads come from</h2>
        <ul className="grid gap-3">
          {SOURCES.map((s) => (
            <li key={s.name} className="rounded-[12px] border border-border bg-card p-4 shadow-card">
              <p className="font-medium">{s.name}</p>
              <p className="text-sm text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4">
        <h2 className="text-xl font-semibold">Decisions behind it</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          {DECISIONS.map((d) => (
            <div key={d.title} className="grid gap-1">
              <dt className="font-medium">{d.title}</dt>
              <dd className="text-sm text-muted-foreground">{d.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-3">
        <h2 className="text-xl font-semibold">How it&apos;s built</h2>
        <p>
          Next.js and TypeScript on Vercel, with Postgres through Prisma. Collectors run once a day on a schedule
          and stop before the platform&apos;s time limit, picking up where they left off the next day. My real data and
          the public demo live in separate database schemas, so a visitor&apos;s request has no path to mine. The demo
          holds fictional sample companies plus the real companies ScoutReach found on its own, and it resets
          every hour.
        </p>
      </section>

      <footer className="border-t pt-6 text-sm text-muted-foreground">
        Built by Brigid.{" "}
        <Link href="/today" className="underline underline-offset-4">
          Open the demo
        </Link>
      </footer>
    </article>
  );
}
