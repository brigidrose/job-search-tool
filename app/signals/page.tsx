"use client";

import Link from "next/link";
import { useState } from "react";
import { AddCompanyDialog } from "@/components/add-company-dialog";
import { CollectorStatus } from "@/components/collector-status";
import { LeadCard } from "@/components/leads/lead-card";
import { QuickJobSearch } from "@/components/quick-job-search";
import { cn } from "@/lib/utils";
import { useSearchProfile, useSignals, type FeedView } from "@/lib/api";
import { summarizeProfile } from "@/lib/search-profile";

const VIEWS: { value: FeedView; label: string }[] = [
  { value: "new", label: "To review" },
  { value: "snoozed", label: "Snoozed" },
  { value: "skipped", label: "Skipped" },
];

// Rendering every lead at once gets slow; show more on request.
const PAGE = 50;

export default function SignalsPage() {
  const [view, setView] = useState<FeedView>("new");
  const [shown, setShown] = useState(PAGE);
  const { data, isPending, error } = useSignals(view);
  const profile = useSearchProfile();

  return (
    <div className="grid gap-6 *:min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Signals</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Companies that just raised money or posted a matching role, ranked by fit with{" "}
            {profile.data ? (
              <>
                your profile ({summarizeProfile(profile.data)}).{" "}
                <Link href="/settings/profile" className="underline underline-offset-4">
                  Edit
                </Link>
              </>
            ) : (
              "your profile."
            )}{" "}
            Scores only sort; nothing is hidden unless you skip it.
          </p>
        </div>
        <AddCompanyDialog />
      </div>

      <CollectorStatus />

      <div className="flex gap-1 border-b" role="tablist">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            role="tab"
            aria-selected={view === v.value}
            onClick={() => {
              setView(v.value);
              setShown(PAGE);
            }}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm",
              view === v.value
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load signals: {error.message}</p>
      ) : data.leads.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {view === "new" ? "No leads to review. New ones arrive with each daily check." : `No ${view} leads.`}
        </p>
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground">{data.leads.length} leads, best fit first</p>
          {data.leads.slice(0, shown).map((lead) => (
            <LeadCard key={lead.company.id} lead={lead} />
          ))}
          {shown < data.leads.length && (
            <button
              onClick={() => setShown((n) => n + PAGE)}
              className="rounded-lg border p-2 text-sm text-muted-foreground hover:bg-muted"
            >
              Show {Math.min(PAGE, data.leads.length - shown)} more
            </button>
          )}
        </div>
      )}

      <QuickJobSearch />
    </div>
  );
}
