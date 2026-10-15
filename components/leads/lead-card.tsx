import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/components/format";
import { FitReasons } from "./fit-reasons";
import { SignalList } from "./signal-list";
import { TriageActions } from "./triage-actions";
import type { LeadRow } from "@/lib/types";

export function LeadCard({ lead }: { lead: LeadRow }) {
  const c = lead.company;
  const facts = [
    c.location ?? (c.remote ? "Remote" : null),
    c.stage && `${c.stage}${c.stageIsEstimate ? " (est.)" : ""}`,
    c.industry,
  ].filter(Boolean);

  return (
    <article className="grid gap-3 rounded-[12px] border border-border bg-card shadow-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/companies/${c.id}`} className="font-medium underline-offset-4 hover:underline">
              {c.name}
            </Link>
            {lead.isNew && <Badge>New</Badge>}
            {lead.labels.map((label) => (
              <Badge key={label} variant="secondary">
                {label}
              </Badge>
            ))}
            {c.remote && <Badge variant="outline">Remote</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            {facts.join(" · ")}
            {facts.length > 0 && " · "}
            {lead.contactCount > 0
              ? `${lead.contactCount} contact${lead.contactCount === 1 ? "" : "s"}`
              : "No contact found yet"}
          </p>
        </div>
        <TriageActions lead={lead} />
      </div>
      <SignalList signals={lead.signals} limit={3} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <FitReasons fit={lead.fit} />
        {lead.triage.state === "skipped" && (
          <p className="text-xs text-muted-foreground">Skipped: {lead.triage.skippedReason}</p>
        )}
        {lead.triage.state === "snoozed" && (
          <p className="text-xs text-muted-foreground">Snoozed until {formatDate(lead.triage.snoozedUntil)}</p>
        )}
      </div>
    </article>
  );
}
