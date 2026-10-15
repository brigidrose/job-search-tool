"use client";

import Link from "next/link";
import { formatDate } from "@/components/format";
import { LeadCard } from "@/components/leads/lead-card";
import { useToday } from "@/lib/api";

export default function TodayPage() {
  const { data, isPending, error } = useToday();

  return (
    <div className="grid gap-8 *:min-w-0">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Today</h1>
        <p className="text-sm text-muted-foreground">
          {data ? `New since ${formatDate(data.since)}.` : "What's new since your last visit."}{" "}
          Follow-ups due will appear here in the next phase.
        </p>
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load Today: {error.message}</p>
      ) : (
        <>
          <section className="grid gap-3">
            <h2 className="text-lg font-semibold">
              New leads <span className="text-sm font-normal text-muted-foreground">{data.newLeads.length}</span>
            </h2>
            {data.newLeads.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Nothing new since your last visit.{" "}
                <Link href="/signals" className="underline underline-offset-4">
                  See every lead
                </Link>
              </p>
            ) : (
              data.newLeads.map((lead) => <LeadCard key={lead.company.id} lead={lead} />)
            )}
          </section>

          {data.trackedUpdates.length > 0 && (
            <section className="grid gap-3">
              <h2 className="text-lg font-semibold">New at companies you track</h2>
              {data.trackedUpdates.map((lead) => (
                <LeadCard key={lead.company.id} lead={lead} />
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
