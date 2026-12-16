"use client";

import { Menu } from "@base-ui/react/menu";
import { CheckSquareIcon, ChevronRightIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AddCompanyDialog } from "@/components/add-company-dialog";
import { AppliedDialog } from "@/components/applied-dialog";
import { CollectorStatus } from "@/components/collector-status";
import { relativeDay } from "@/components/format";
import { CheckForLeads } from "@/components/leads/check-for-leads";
import { LeadCard } from "@/components/leads/lead-card";
import { WatchDialog } from "@/components/watch-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useLeads,
  useLogOutreach,
  useSearchProfile,
  useSession,
  useToday,
  useUpdateOpportunity,
  useUpdateOutreach,
  type TodayData,
} from "@/lib/api";
import type { TodayActivity, TodayReminder } from "@/lib/leads";
import { summarizeProfile } from "@/lib/search-profile";
import { cn } from "@/lib/utils";
import type { LeadRow as Lead, LeadTags } from "@/lib/types";

/**
 * The home page. Leads on the left, best fit first; on the right, what to do
 * next and what happened recently. On a narrow screen the right column
 * follows the leads.
 */
export default function TodayPage() {
  const [today] = useState(() =>
    new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
  );
  const { data } = useToday();

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="grid min-w-0 gap-7">
        <section className="grid gap-2">
          <h1 className="text-2xl font-semibold">{today}</h1>
          {data && <CheckForLeads lastDiscoverAt={data.lastDiscoverAt} />}
        </section>
        <Leads />
      </div>
      <aside className="grid min-w-0 gap-8">
        <ToDo data={data} />
        <RecentActivity data={data} />
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- Leads

type Tab = "review" | "skipped" | "older";

const FILTERS: { key: keyof LeadTags; label: string }[] = [
  { key: "hasMatchingRole", label: "Has a matching role" },
  { key: "remote", label: "Remote" },
  { key: "inRegion", label: "In my locations" },
  { key: "stageFits", label: "Stage fits" },
  { key: "recentlyFunded", label: "Recently funded" },
  { key: "noRolesYet", label: "No roles yet" },
];

const toReview = (l: Lead) => l.triage.state === "new" && !l.stale;

function inTab(lead: Lead, tab: Tab) {
  if (tab === "review") return toReview(lead);
  if (tab === "skipped") return lead.triage.state === "skipped";
  return lead.triage.state === "new" && lead.stale;
}

const EMPTY: Record<Tab, string> = {
  review: "Nothing left to review. Check now looks for more.",
  skipped: "Nothing skipped.",
  older: "No older leads.",
};

// Rendering every lead at once gets slow; show more on request.
const PAGE = 30;

function Leads() {
  const [tab, setTab] = useState<Tab>("review");
  const [filters, setFilters] = useState<Set<keyof LeadTags>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [weaker, setWeaker] = useState(false);
  const { data, isPending, error } = useLeads();
  const profile = useSearchProfile();
  const { data: session } = useSession();

  const all = useMemo(() => data?.leads ?? [], [data]);
  const count = (t: Tab) => all.filter((l) => inTab(l, t)).length;
  const inThisTab = useMemo(() => all.filter((l) => inTab(l, tab)), [all, tab]);
  const q = query.trim().toLowerCase();
  const visible = inThisTab.filter(
    (l) =>
      [...filters].every((f) => l.tags[f]) &&
      (!q || l.company.name.toLowerCase().includes(q) || !!l.bestRole?.title.toLowerCase().includes(q)),
  );

  // To review splits by fit, with the weaker half behind a button.
  const strong = visible.filter((l) => l.fit.badge === "strong");
  const good = visible.filter((l) => l.fit.badge === "good");
  const rest = visible.filter((l) => l.fit.badge === "fair" || l.fit.badge === "weak");
  const groups =
    tab === "review"
      ? [
          { title: "Strong fit", rows: strong },
          { title: "Good fit", rows: good },
          ...(weaker || strong.length + good.length === 0 ? [{ title: "Weaker matches", rows: rest }] : []),
        ].filter((g) => g.rows.length > 0)
      : [{ title: tab === "skipped" ? "Skipped" : "Older", rows: visible }].filter((g) => g.rows.length > 0);

  // Page across the groups in order.
  let left = shown;
  const paged = groups.map((g) => {
    const rows = g.rows.slice(0, Math.max(0, left));
    left -= rows.length;
    return { ...g, rows, total: g.rows.length };
  });
  const listed = paged.reduce((n, g) => n + g.rows.length, 0);
  const listable = groups.reduce((n, g) => n + g.rows.length, 0);

  const toggle = (key: keyof LeadTags) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setShown(PAGE);
      return next;
    });

  const tabs: { value: Tab; label: string }[] = [
    { value: "review", label: "To review" },
    { value: "skipped", label: "Skipped" },
    ...(count("older") > 0 ? [{ value: "older" as const, label: "Older" }] : []),
  ];

  const nudges = data?.nudges;
  const nudgeNote = nudges
    ? [
        nudges.location >= 3 && `location (${nudges.location})`,
        nudges.stage >= 3 && `stage (${nudges.stage})`,
        nudges.role >= 3 && `role (${nudges.role})`,
      ].filter(Boolean)
    : [];

  return (
    <section className="grid gap-4" aria-labelledby="leads-heading">
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="leads-heading" className="text-xl font-semibold">
            Leads
          </h2>
          <AddLeadMenu />
        </div>
        <p className="text-sm text-muted-foreground">
          {profile.data ? `Matched to ${summarizeProfile(profile.data)}, best fit first.` : "Best fit first."} Saving
          one moves it to Outreach.{" "}
          <Link href="/settings/profile" className="font-medium text-primary underline-offset-4 hover:underline">
            Edit search profile
          </Link>
        </p>
      </div>

      {data && !data.lastDiscoverAt && session?.isOwner && (
        <p className="rounded-[12px] border border-dashed bg-card p-3 text-sm">
          ScoutReach hasn&apos;t read job boards, Hacker News or funding news yet, so only SEC filings show so far.
          Press <span className="font-medium">Check now</span> above to start; each press checks more companies&apos;
          job boards, and the daily check keeps it going after that.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Which leads" className="inline-flex gap-0.5 rounded-[11px] bg-white/55 p-1 ring-1 ring-border">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => {
                setTab(t.value);
                setShown(PAGE);
              }}
              className={cn(
                "h-8 rounded-[8px] px-3.5 text-sm font-medium",
                tab === t.value ? "bg-white text-foreground shadow-card" : "text-secondary-text hover:text-foreground",
              )}
            >
              {t.label}
              {data && <span className="ml-1.5 font-normal text-muted-foreground tabular-nums">{count(t.value)}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-[1_1_16rem] justify-end gap-2">
          <label className="relative w-full max-w-64">
            <SearchIcon className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <span className="sr-only">Search companies and roles</span>
            <Input
              type="search"
              className="h-9 bg-white pl-9"
              placeholder="Search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(PAGE);
              }}
            />
          </label>
          <Button
            variant="outline"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((o) => !o)}
            className={cn("h-9 bg-white", filters.size > 0 && "border-primary")}
          >
            <SlidersHorizontalIcon aria-hidden />
            {filters.size ? `Filters · ${filters.size}` : "Filters"}
          </Button>
        </div>
      </div>

      {filtersOpen && (
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const on = filters.has(f.key);
            const n = inThisTab.filter((l) => l.tags[f.key]).length;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(f.key)}
                className={cn(
                  "h-8 rounded-full border px-3 text-[13px]",
                  on
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-white text-secondary-text hover:bg-accent",
                )}
              >
                {f.label} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      )}

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading leads…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load leads: {error.message}</p>
      ) : paged.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          {filters.size || q ? "No leads match these filters." : EMPTY[tab]}
        </p>
      ) : (
        <div className="grid gap-6">
          {paged.map((g) =>
            g.rows.length === 0 ? null : (
              <div key={g.title} className="grid gap-2.5">
                <h3 className="flex items-baseline gap-2.5 text-base font-semibold">
                  {g.title}
                  <span className="font-[family-name:var(--font-inter)] text-sm font-normal text-muted-foreground">
                    {g.total}
                  </span>
                </h3>
                <ul className="overflow-hidden rounded-[14px] border border-border bg-card shadow-card">
                  {g.rows.map((lead) => (
                    <LeadCard key={lead.company.id} lead={lead} />
                  ))}
                </ul>
              </div>
            ),
          )}
          <div className="flex flex-wrap gap-2">
            {listed < listable && (
              <Button variant="outline" className="bg-white" onClick={() => setShown((n) => n + PAGE)}>
                Show {Math.min(PAGE, listable - listed)} more
              </Button>
            )}
            {tab === "review" && !weaker && rest.length > 0 && strong.length + good.length > 0 && (
              <Button
                variant="outline"
                className="bg-white"
                onClick={() => {
                  setWeaker(true);
                  setShown((n) => Math.max(n, listed + PAGE));
                }}
              >
                Show {rest.length} weaker {rest.length === 1 ? "match" : "matches"}
              </Button>
            )}
          </div>
        </div>
      )}

      {nudgeNote.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Ranking leans away from what you keep skipping: {nudgeNote.join(", ")}.
        </p>
      )}
      <CollectorStatus />
    </section>
  );
}

type Adding = "applied" | "watch" | "company" | null;

/** One button for every way a lead gets in by hand. */
function AddLeadMenu() {
  const [adding, setAdding] = useState<Adding>(null);
  const close = (open: boolean) => !open && setAdding(null);
  const items: { value: Exclude<Adding, null>; label: string; note: string }[] = [
    { value: "applied", label: "I applied somewhere", note: "Log a role you applied to outside ScoutReach" },
    { value: "watch", label: "Watch a company's job board", note: "See its new roles here as they're posted" },
    { value: "company", label: "Add a company by hand", note: "For a company you heard about elsewhere" },
  ];
  return (
    <>
      <Menu.Root>
        <Menu.Trigger render={<Button variant="outline" className="bg-white" />}>
          <PlusIcon aria-hidden />
          Add a lead
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner sideOffset={6} align="end" className="z-50">
            <Menu.Popup className="grid w-72 rounded-[12px] border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
              {items.map((item) => (
                <Menu.Item
                  key={item.value}
                  onClick={() => setAdding(item.value)}
                  className="grid cursor-pointer gap-0.5 rounded-[8px] px-3 py-2.5 text-sm outline-none data-[highlighted]:bg-accent"
                >
                  {item.label}
                  <span className="text-[13px] text-muted-foreground">{item.note}</span>
                </Menu.Item>
              ))}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <AppliedDialog open={adding === "applied"} onOpenChange={close} />
      <WatchDialog open={adding === "watch"} onOpenChange={close} />
      <AddCompanyDialog open={adding === "company"} onOpenChange={close} />
    </>
  );
}

// ---------------------------------------------------------------- To do

const REMIND_AGAIN_DAYS = 3;

const REMINDER_KIND: Record<TodayReminder["kind"], string> = {
  message: "No reply yet",
  applied: "Follow up",
  saved: "Saved, not contacted",
};

function ToDo({ data }: { data: TodayData | undefined }) {
  const n = data ? data.reminders.length + data.moreReminders : null;
  return (
    <section
      aria-labelledby="todo-heading"
      className="grid gap-3 rounded-[16px] border border-todo-border bg-todo-bg p-5 shadow-card"
    >
      <div className="flex items-center gap-2.5">
        <CheckSquareIcon className="size-[18px] text-todo-fg" aria-hidden />
        <h2 id="todo-heading" className="text-lg font-semibold">
          To do
        </h2>
        {n !== null && n > 0 && (
          <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-todo-badge px-1.5 text-[13px] font-semibold text-white tabular-nums">
            {n}
          </span>
        )}
      </div>
      {!data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : data.reminders.length === 0 ? (
        <p className="py-1 text-sm text-secondary-text">
          You&apos;re all caught up. Reminders show up here when a follow-up is due.
        </p>
      ) : (
        <>
          <ul className="grid gap-2.5">
            {data.reminders.map((r) => (
              <ReminderItem key={r.outreachId ?? r.opportunityId} item={r} />
            ))}
          </ul>
          {data.moreReminders > 0 && (
            <Link href="/outreach" className="text-sm font-medium text-todo-fg underline-offset-4 hover:underline">
              {data.moreReminders} more on Outreach
            </Link>
          )}
        </>
      )}
    </section>
  );
}

function reminderText(item: TodayReminder) {
  const when = item.since ? relativeDay(item.since) : null;
  switch (item.kind) {
    case "message":
      return `You wrote to ${item.contact?.name ?? "someone"} at ${item.company.name}${when ? ` ${when}` : ""}. Follow up?`;
    case "applied":
      return `You applied${item.roleTitle ? ` for ${item.roleTitle}` : ""} at ${item.company.name}${when ? ` ${when}` : ""}. Message someone there?`;
    case "saved":
      return `You saved ${item.company.name}${when ? ` ${when}` : ""}. Find someone to reach out to?`;
  }
}

function ReminderItem({ item }: { item: TodayReminder }) {
  const log = useLogOutreach();
  const updateOutreach = useUpdateOutreach();
  const updateOpp = useUpdateOpportunity();
  const busy = log.isPending || updateOutreach.isPending || updateOpp.isPending;
  const onError = (err: Error) => toast.error(err.message);

  async function followedUp() {
    try {
      if (item.outreachId) await updateOutreach.mutateAsync({ id: item.outreachId, nextFollowUpAt: null });
      await log.mutateAsync({
        companyId: item.company.id,
        contactId: item.contact?.id ?? null,
        channel: "email",
        note: "Follow-up",
      });
      toast.success(`Logged. Next check-in with ${item.company.name} in a week.`);
    } catch (err) {
      onError(err as Error);
    }
  }

  function gotReply() {
    if (item.outreachId) updateOutreach.mutate({ id: item.outreachId, responded: true }, { onError });
  }

  function later() {
    const done = () => toast.success(`I'll remind you about ${item.company.name} in ${REMIND_AGAIN_DAYS} days.`);
    if (item.outreachId) {
      const at = new Date(Date.now() + REMIND_AGAIN_DAYS * 86_400_000).toISOString();
      updateOutreach.mutate({ id: item.outreachId, nextFollowUpAt: at }, { onSuccess: done, onError });
    } else {
      updateOpp.mutate({ id: item.opportunityId, followUpDays: REMIND_AGAIN_DAYS }, { onSuccess: done, onError });
    }
  }

  return (
    <li className="grid gap-3 rounded-[12px] bg-white p-4 text-sm shadow-card">
      <div className="grid gap-0.5">
        <span className="text-xs font-semibold tracking-wide text-todo-fg uppercase">{REMINDER_KIND[item.kind]}</span>
        <p>
          <Link href={`/companies/${item.company.id}`} className="underline-offset-4 hover:underline">
            {reminderText(item)}
          </Link>
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {item.kind === "message" ? (
          <>
            <Button size="sm" disabled={busy} onClick={followedUp}>
              I followed up
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={gotReply}>
              Got a reply
            </Button>
          </>
        ) : (
          <Button size="sm" nativeButton={false} render={<Link href={`/companies/${item.company.id}#outreach`} />}>
            {item.kind === "saved" ? "Find people" : "Write a note"}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={later}>
          Later
        </Button>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------- Recent activity

// New roles and news open the company; everything you did opens Outreach.
const opensCompany = (a: TodayActivity) => a.kind === "roles" || a.kind === "news";

function RecentActivity({ data }: { data: TodayData | undefined }) {
  const w = data?.week;
  const stats = w
    ? [`${w.saved} saved`, `${w.applied} applied`, `${w.replies} ${w.replies === 1 ? "reply" : "replies"}`].join(" · ")
    : null;
  return (
    <section aria-labelledby="activity-heading" className="grid gap-2.5">
      <div className="grid gap-0.5">
        <h2 id="activity-heading" className="text-lg font-semibold">
          Recent activity
        </h2>
        {stats && <p className="text-[13px] text-muted-foreground">This week: {stats}</p>}
      </div>
      {!data ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : data.activity.length === 0 ? (
        <p className="rounded-[14px] border border-dashed border-input p-5 text-sm text-muted-foreground">
          Nothing yet this week. Save a lead or log an application and it shows up here.
        </p>
      ) : (
        <>
          <ol className="overflow-hidden rounded-[14px] border border-border bg-card shadow-card">
            {data.activity.map((a) => (
              <li key={a.key} className="border-b border-border last:border-b-0">
                <Link
                  href={opensCompany(a) ? `/companies/${a.company.id}` : "/outreach"}
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-white/70"
                >
                  <span className="w-14 shrink-0 text-[13px] text-muted-foreground first-letter:uppercase">
                    {relativeDay(a.at)}
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <span>{a.text}</span>
                    <span className="text-xs text-muted-foreground">
                      {opensCompany(a) ? `Opens ${a.company.name}` : "Opens Outreach"}
                    </span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
          {data.moreActivity > 0 && (
            <p className="text-xs text-muted-foreground">And {data.moreActivity} more earlier this week.</p>
          )}
        </>
      )}
    </section>
  );
}
