"use client";

import { SearchIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AddCompanyDialog } from "@/components/add-company-dialog";
import { AppliedDialog } from "@/components/applied-dialog";
import { CollectorStatus } from "@/components/collector-status";
import { relativeDay } from "@/components/format";
import { LeadRow } from "@/components/leads/lead-row";
import { WatchDialog } from "@/components/watch-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDiscover, useLeads, useSearchProfile, useSession, type DiscoverSummary } from "@/lib/api";
import { summarizeProfile } from "@/lib/search-profile";
import { cn } from "@/lib/utils";
import type { LeadRow as Lead, LeadTags } from "@/lib/types";

type Tab = "strong" | "new" | "saved" | "all";
type AllState = "review" | "snoozed" | "skipped" | "archived";

const TABS: { value: Tab; label: string; empty: string }[] = [
  { value: "strong", label: "Strong matches", empty: "No strong matches to review right now." },
  { value: "new", label: "New this week", empty: "Nothing new this week yet." },
  { value: "saved", label: "Saved", empty: "Nothing saved yet. Save a lead to track it." },
  { value: "all", label: "All", empty: "No leads here." },
];

const ALL_STATES: { value: AllState; label: string }[] = [
  { value: "review", label: "To review" },
  { value: "snoozed", label: "Snoozed" },
  { value: "skipped", label: "Skipped" },
  { value: "archived", label: "Archived" },
];

const FILTERS: { key: keyof LeadTags; label: string }[] = [
  { key: "hasMatchingRole", label: "Has matching role" },
  { key: "remote", label: "Remote" },
  { key: "inRegion", label: "In my locations" },
  { key: "stageFits", label: "Stage fits" },
  { key: "recentlyFunded", label: "Recently funded" },
  { key: "noRolesYet", label: "No roles yet" },
];

const toReview = (l: Lead) => l.triage.state === "new" && !l.stale;

function inTab(lead: Lead, tab: Tab, allState: AllState) {
  switch (tab) {
    case "strong":
      return toReview(lead) && (lead.fit.badge === "strong" || lead.fit.badge === "good");
    case "new":
      return toReview(lead) && lead.foundThisWeek;
    case "saved":
      return lead.triage.state === "saved";
    case "all":
      if (allState === "archived") return lead.triage.state === "new" && lead.stale;
      if (allState === "review") return toReview(lead);
      return lead.triage.state === allState;
  }
}

// Rendering every lead at once gets slow; show more on request.
const PAGE = 40;

function discoverToast(r: DiscoverSummary) {
  const d = r.discovery;
  const parts = [
    "kept" in d.hn ? `${d.hn.kept} from Hacker News` : null,
    "funding" in d.news ? `${d.news.funding + d.news.leadership} from the news` : null,
    `${d.lookups.found} new job boards found`,
    `${d.lookups.newRoles + r.boards.newSignals} new matching roles`,
  ].filter(Boolean);
  return parts.join(", ");
}

export default function LeadsPage() {
  const [tab, setTab] = useState<Tab>("strong");
  const [allState, setAllState] = useState<AllState>("review");
  const [filters, setFilters] = useState<Set<keyof LeadTags>>(new Set());
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const { data, isPending, error } = useLeads();
  const profile = useSearchProfile();
  const { data: session } = useSession();
  const discover = useDiscover();

  const inThisTab = useMemo(
    () => (data?.leads ?? []).filter((l) => inTab(l, tab, allState)),
    [data, tab, allState],
  );
  const q = query.trim().toLowerCase();
  const visible = inThisTab.filter(
    (l) =>
      [...filters].every((f) => l.tags[f]) &&
      (!q || l.company.name.toLowerCase().includes(q) || l.bestRole?.title.toLowerCase().includes(q)),
  );
  const counts = (t: Tab) => (data?.leads ?? []).filter((l) => inTab(l, t, "review")).length;

  const toggle = (key: keyof LeadTags) =>
    setFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setShown(PAGE);
      return next;
    });

  const nudges = data?.nudges;
  const nudgeNote = nudges
    ? [
        nudges.location >= 3 && `location (${nudges.location})`,
        nudges.stage >= 3 && `stage (${nudges.stage})`,
        nudges.role >= 3 && `role (${nudges.role})`,
      ].filter(Boolean)
    : [];

  return (
    <div className="grid gap-5 *:min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Leads</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Companies hiring for what you want, read straight from their job boards, plus companies that
            just raised money.{" "}
            {profile.data && (
              <>
                Matched to {summarizeProfile(profile.data)}.{" "}
                <Link href="/settings/profile" className="underline underline-offset-4">
                  Edit profile
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={discover.isPending || !session?.isOwner}
            title={session?.isOwner ? undefined : "The demo gets new companies from the daily run"}
            onClick={() => {
              const id = toast.loading("Reading Hacker News, funding news, and job boards…");
              discover.mutate(undefined, {
                onSuccess: (r) => toast.success(discoverToast(r), { id }),
                onError: (err) => toast.error(err.message, { id }),
              });
            }}
          >
            <SparklesIcon aria-hidden />
            {discover.isPending ? "Looking…" : "Find more"}
          </Button>
          <WatchDialog />
          <AppliedDialog />
          <AddCompanyDialog />
        </div>
      </div>

      {data && !data.lastDiscoverAt && session?.isOwner && (
        <p className="rounded-[12px] border border-dashed p-3 text-sm">
          ScoutReach hasn&apos;t read job boards, Hacker News or funding news yet, so only SEC filings show so
          far. Press <span className="font-medium">Find more</span> to start; each press checks more companies&apos;
          job boards, and the daily run keeps it going after that.
        </p>
      )}

      <div className="flex gap-1 overflow-x-auto border-b" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => {
              setTab(t.value);
              setShown(PAGE);
            }}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm",
              tab === t.value
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {data && t.value !== "all" && (
              <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{counts(t.value)}</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tab === "all" && (
          <select
            aria-label="Which leads"
            className="h-8 rounded-md border bg-background px-2 text-sm"
            value={allState}
            onChange={(e) => {
              setAllState(e.target.value as AllState);
              setShown(PAGE);
            }}
          >
            {ALL_STATES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        )}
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
                "rounded-full border px-3 py-1 text-xs",
                on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {f.label} <span className="tabular-nums opacity-70">{n}</span>
            </button>
          );
        })}
        <label className="relative ml-auto w-full sm:w-56">
          <SearchIcon className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <span className="sr-only">Search companies and roles</span>
          <Input
            className="h-8 pl-8"
            placeholder="Search companies or roles"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load leads: {error.message}</p>
      ) : visible.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {filters.size || q ? "No leads match these filters." : TABS.find((t) => t.value === tab)!.empty}
          {tab === "strong" && !filters.size && (
            <>
              {" "}
              <button className="underline underline-offset-4" onClick={() => setTab("all")}>
                See all leads
              </button>
            </>
          )}
        </p>
      ) : (
        <section className="rounded-[12px] border border-border bg-card px-3 shadow-card">
          <ol>
            {visible.slice(0, shown).map((lead) => (
              <LeadRow key={lead.company.id} lead={lead} />
            ))}
          </ol>
          {shown < visible.length && (
            <button
              onClick={() => setShown((n) => n + PAGE)}
              className="mb-3 w-full rounded-lg border p-2 text-sm text-muted-foreground hover:bg-muted"
            >
              Show {Math.min(PAGE, visible.length - shown)} more of {visible.length}
            </button>
          )}
        </section>
      )}

      <p className="text-xs text-muted-foreground">
        {visible.length} {visible.length === 1 ? "company" : "companies"}, best fit first. Hover a score to see why.
        {nudgeNote.length > 0 && ` Ranking leans away from what you keep skipping: ${nudgeNote.join(", ")}.`}
        {data?.lastDiscoverAt && ` Last looked for new companies ${relativeDay(data.lastDiscoverAt)}.`}
      </p>

      <CollectorStatus />
    </div>
  );
}
