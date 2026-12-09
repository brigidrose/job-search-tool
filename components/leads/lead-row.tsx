import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { FIT_COLORS } from "@/components/fit-badge";
import { relativeDay } from "@/components/format";
import { cn } from "@/lib/utils";
import { FIT_LABELS, type LeadRow as Lead } from "@/lib/types";
import { TriageActions } from "./triage-actions";

/** "3 days ago", or "" when there's no date. */
function ago(iso: string | null) {
  if (!iso) return "";
  const text = relativeDay(iso);
  return text === "today" ? "today" : text.startsWith("in ") ? "" : text;
}

/**
 * One company on one compact row: fit, name and basics, the best-fitting
 * open role, why it's worth a look now, and the triage buttons.
 */
export function LeadRow({ lead }: { lead: Lead }) {
  const c = lead.company;
  const role = lead.bestRole;
  const basics = [
    c.location ?? (lead.tags.remote ? "Remote" : null),
    c.stage && `${c.stage}${c.stageIsEstimate ? " (est.)" : ""}`,
  ].filter(Boolean);
  const when = ago(lead.whyNow.date);

  return (
    <li className="grid gap-x-4 gap-y-2 border-b border-border px-1 py-3 last:border-b-0 md:grid-cols-[3.5rem_minmax(0,1.1fr)_minmax(0,1.4fr)_auto] md:items-center">
      <span
        className={cn(
          "inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-medium tabular-nums md:w-12 md:justify-center",
          FIT_COLORS[lead.fit.badge],
        )}
        title={`${FIT_LABELS[lead.fit.badge]} fit\n${lead.fit.reasoning.join("\n")}`}
      >
        {lead.fit.score}
        <span className="sr-only"> out of 10, {FIT_LABELS[lead.fit.badge]} fit</span>
      </span>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2">
          <Link href={`/companies/${c.id}`} className="truncate font-medium underline-offset-4 hover:underline">
            {c.name}
          </Link>
          {lead.isNew && (
            <span className="rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">New</span>
          )}
        </div>
        {basics.length > 0 && <p className="truncate text-xs text-muted-foreground">{basics.join(" · ")}</p>}
      </div>

      <div className="min-w-0 text-sm">
        {role ? (
          <p className="flex min-w-0 items-baseline gap-1.5">
            <a
              href={role.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 items-center gap-1 underline-offset-4 hover:underline"
            >
              <span className="truncate">{role.title}</span>
              <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            </a>
            {(role.remote || role.location) && (
              <span className="shrink-0 truncate text-xs text-muted-foreground">
                {role.remote ? "Remote" : role.location}
              </span>
            )}
          </p>
        ) : (
          <p className="text-muted-foreground">
            {lead.otherRoles > 0
              ? `No matching role (${lead.otherRoles} other${lead.otherRoles === 1 ? "" : "s"})`
              : c.boardCheckedAt
                ? "No open roles yet"
                : "Job board not checked yet"}
          </p>
        )}
        <p className="truncate text-xs text-muted-foreground">
          {lead.whyNow.text}
          {when && ` · ${when}`}
          {role && lead.otherRoles > 0 && ` · ${lead.otherRoles} other role${lead.otherRoles === 1 ? "" : "s"} here`}
        </p>
      </div>

      <div className="flex items-center gap-2 md:justify-end">
        {lead.triage.state === "saved" ? (
          <span className="text-xs text-muted-foreground">Saved</span>
        ) : (
          <TriageActions lead={lead} />
        )}
      </div>
    </li>
  );
}
