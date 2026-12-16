import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import { HiringTimeline } from "@/components/landing/hiring-timeline";
import { cn } from "@/lib/utils";
import styles from "@/components/landing/landing.module.css";

export const metadata: Metadata = {
  title: "ScoutReach: find the job before it's a job post",
  description:
    "ScoutReach is a job search tool in progress, built by Brigid. It's designed to spot companies about to hire from public filings, job boards and news, then point you to who to write to.",
};

const CODE_URL = "https://github.com/brigidrose/job-search-tool";

const SIGNALS = [
  { className: styles.s1, color: "var(--primary)", text: "Form D: Zenith raised $40M" },
  { className: styles.s2, color: "#6A4BC4", text: "New VP of Product at Zenith" },
  { className: styles.s3, color: "#E0A93A", text: "Ashby: 2 new PM roles" },
  { className: styles.s4, color: "var(--good)", text: "HN Who's hiring: Zenith" },
];

const SOURCES = ["SEC filings", "Greenhouse", "Lever", "Ashby", "Hacker News", "Funding news", "Workable", "SmartRecruiters"];

const RANKS = [
  { name: "Zenith Robotics", label: "Strong", color: "var(--good)", width: "92%", delay: "0s" },
  { name: "Halo Ops", label: "Good", color: "#6A4BC4", width: "68%", delay: ".3s" },
  { name: "Northwind", label: "Weak", color: "var(--muted-foreground)", width: "30%", delay: ".6s" },
];

const pill = "inline-flex items-center gap-2 rounded-full px-5 py-3 text-[15px] font-semibold transition hover:-translate-y-px";
const primaryPill = cn(pill, "bg-primary text-primary-foreground hover:bg-primary/90");

export default function LandingPage() {
  return (
    <div className={cn(styles.page, "w-full")}>
      <header className="mx-auto flex max-w-[1160px] items-center gap-6 px-5 py-5 sm:px-7">
        <Link href="/" className="inline-flex items-center gap-2.5 font-[family-name:var(--font-display)] text-[22px] font-extrabold tracking-tight">
          <span className="inline-flex size-[26px] items-center justify-center rounded-full bg-primary shadow-[0_0_0_5px_rgba(181,69,42,.15)]">
            <span className="size-2 rounded-full bg-white" />
          </span>
          ScoutReach
        </Link>
        <nav className="ml-auto flex items-center gap-5 text-sm font-medium">
          <a href="#how" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            How it works
          </a>
          <a href={CODE_URL} target="_blank" rel="noopener noreferrer" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            Code on GitHub
          </a>
          <Link href="/today" className={cn(primaryPill, "px-4 py-2 text-sm")}>
            Try the demo
          </Link>
        </nav>
      </header>

      {/* Hero */}
      <section className="mx-auto flex max-w-[1160px] flex-wrap items-center gap-12 px-5 pt-10 pb-10 sm:px-7 sm:pt-12">
        <div className="grid min-w-0 flex-[1_1_460px] gap-6">
          <span className="inline-flex items-center gap-2 justify-self-start rounded-full border border-border bg-white/70 px-3 py-1.5 text-[13px] font-medium text-muted-foreground">
            <span className="size-2 rounded-full bg-[#E0A93A] shadow-[0_0_0_4px_rgba(224,169,58,.2)]" />
            In active development, built in public
          </span>
          <h1 className="text-5xl leading-[0.98] font-extrabold tracking-[-0.02em] sm:text-7xl">
            Find the job
            <br />
            before it&apos;s a
            <br />
            <span className="text-primary italic">job post.</span>
          </h1>
          <p className="max-w-[30ch] text-xl text-muted-foreground">
            A job search tool I&apos;m building to spot companies about to hire, then point you to who to write to.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/today" className={primaryPill}>
              Try the demo
              <ArrowRightIcon className="size-4" aria-hidden />
            </Link>
            <a href="#how" className={cn(pill, "border border-border bg-white/70")}>
              See how it works
            </a>
          </div>
          <p className="max-w-[46ch] text-sm text-muted-foreground">
            It&apos;s an early build, so expect rough edges. The demo runs on sample data.
          </p>
        </div>

        <div className="min-w-0 flex-[1_1_440px]" role="img" aria-label="Public news about a company comes together into one ranked lead">
          <div className={styles.scope}>
            <div className={cn(styles.ring, styles.r3)} />
            <div className={cn(styles.ring, styles.r2)} />
            <div className={cn(styles.ring, styles.r1)} />
            <div className={styles.sweep} />
            <div className={styles.pulse} />
            <div className={cn(styles.pulse, styles.pulseLate)} />
            <div className={styles.core}>
              <SearchIcon className="size-[26px] text-white" strokeWidth={2.2} aria-hidden />
            </div>
            {SIGNALS.map((s) => (
              <div key={s.text} className={cn(styles.sig, s.className)}>
                <span className={styles.dot} style={{ background: s.color }} />
                {s.text}
              </div>
            ))}
            <div className={cn(styles.card, styles.lead)}>
              <div className="flex items-center gap-2">
                <span className="font-[family-name:var(--font-display)] text-[17px] font-bold">Zenith Robotics</span>
                <span className="rounded-full bg-new-bg px-2 py-0.5 text-[11px] font-semibold text-new-fg">New</span>
                <span className="ml-auto text-xs font-semibold text-good">Strong fit</span>
              </div>
              <div className="mt-0.5 text-sm font-medium">Senior Product Manager, Autonomy</div>
              <div className="mt-1 text-[13px] text-muted-foreground">Remote · Series B · raised $40M 3 days ago</div>
              <div className="mt-2.5 flex items-center gap-2 border-t border-border pt-2.5 text-[13px]">
                <span className="inline-flex size-[22px] items-center justify-center rounded-full bg-todo-bg text-[11px] font-bold text-todo-fg">
                  VP
                </span>
                <span className="text-muted-foreground">Write to the new VP of Product</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="mx-auto max-w-[1160px] px-5 py-14 sm:px-7 sm:py-18">
        <HiringTimeline />
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-[1160px] scroll-mt-6 px-5 pt-10 pb-18 sm:px-7">
        <h2 className="mb-8 max-w-[18ch] text-4xl leading-[1.05] font-extrabold sm:text-[44px]">
          What it&apos;s built to do.
        </h2>
        <div className="flex flex-wrap gap-5">
          <Step number="01" title="It reads" text="Reads public filings, job boards and news each morning, straight from the source.">
            <div className={styles.marquee}>
              <div className={styles.track}>
                {[...SOURCES, ...SOURCES].map((s, i) => (
                  <span key={i} className={styles.chip} aria-hidden={i >= SOURCES.length}>
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </Step>
          <Step number="02" title="It ranks" text="Ranks each company against your titles, places and stage, and shows why.">
            <div className="grid gap-2.5 text-[13px]">
              {RANKS.map((r) => (
                <div key={r.name}>
                  <div className="flex justify-between">
                    <span>{r.name}</span>
                    <span className="font-semibold" style={{ color: r.color }}>
                      {r.label}
                    </span>
                  </div>
                  <div className={styles.bar}>
                    <i style={{ "--w": r.width, animationDelay: r.delay } as React.CSSProperties} />
                  </div>
                </div>
              ))}
            </div>
          </Step>
          <Step number="03" title="You reach out" text="Suggests who to write to, gives you a note to start from, and nudges you to follow up.">
            <div className="rounded-xl border border-border bg-white px-3.5 py-3 text-[13px] text-muted-foreground">
              <div className="mb-1 text-xs">To: VP of Product, Zenith</div>
              <span className={styles.typed}>Congrats on the raise! I&apos;d love to help…</span>
            </div>
          </Step>
        </div>
      </section>

      {/* Maker */}
      <section className="mx-auto max-w-[1160px] px-5 pt-10 pb-24 sm:px-7">
        <div className="relative flex flex-wrap items-center gap-10 overflow-hidden rounded-[32px] bg-foreground p-8 text-background sm:p-14">
          <div
            aria-hidden
            className={cn(styles.float, "absolute -top-20 -right-20 size-80 rounded-full opacity-55")}
            style={{ background: "radial-gradient(circle, #B5452A 0, transparent 68%)" }}
          />
          <div
            aria-hidden
            className={cn(styles.float, "absolute -bottom-36 left-[30%] size-[300px] rounded-full opacity-45")}
            style={{ background: "radial-gradient(circle, #6A4BC4 0, transparent 68%)", animationDelay: "2s" }}
          />
          <div className="relative grid min-w-0 flex-[1_1_480px] gap-4">
            <h2 className="text-4xl leading-[1.08] font-extrabold text-background sm:text-[40px]">
              I&apos;m building this for my own job search.
            </h2>
            <p className="max-w-[46ch] text-lg text-[#E9D9E6]">
              I&apos;m Brigid, a product manager. I design, build and test ScoutReach myself, in public, and some parts
              are still rough. Look around to see how I think about a product. The demo runs on sample data, so click
              anything.
            </p>
          </div>
          <div className="relative flex flex-wrap gap-3">
            <Link href="/today" className={primaryPill}>
              Explore the demo
            </Link>
            <a
              href={CODE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(pill, "border border-white/25 bg-white/10 text-background")}
            >
              See the code
            </a>
          </div>
        </div>
        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          Next.js · Postgres · Vercel. Reads public sources politely, with no scraping service.
        </p>
      </section>
    </div>
  );
}

function Step({ number, title, text, children }: { number: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className={cn(styles.card, "flex min-w-0 flex-[1_1_300px] flex-col gap-4 p-6")}>
      <span className="font-[family-name:var(--font-display)] text-[15px] font-bold text-primary">{number}</span>
      <h3 className="text-2xl font-bold">{title}</h3>
      {children}
      <p className="text-[15px] text-muted-foreground">{text}</p>
    </div>
  );
}
