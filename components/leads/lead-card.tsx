"use client";

import { ChevronDownIcon, ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { relativeDay } from "@/components/format";
import { cn } from "@/lib/utils";
import type { LeadRow as Lead } from "@/lib/types";
import { TriageActions } from "./triage-actions";

/** "3 days ago", or "" when there's no date. */
function ago(iso: string | null) {
  if (!iso) return "";
  const text = relativeDay(iso);
  return text === "today" ? "today" : text.startsWith("in ") ? "" : text;
}

/**
 * One company on the home page: name, the best-fitting open role, one line
 * of basics and why it's worth a look now, the reasons it fits on request,
 * and Save or Skip.
 */
export function LeadCard({ lead }: { lead: Lead }) {
  const [whyOpen, setWhyOpen] = useState(false);
  const c = lead.company;
  const role = lead.bestRole;
  const when = ago(lead.whyNow.date);
  const meta = [
    role?.remote ? "Remote" : (role?.location ?? c.location ?? (lead.tags.remote ? "Remote" : null)),
    c.stage && `${c.stage}${c.stageIsEstimate ? " (est.)" : ""}`,
    lead.whyNow.text && `${lead.whyNow.text}${when ? ` ${when}` : ""}`,
    role && lead.otherRoles > 0 && `${lead.otherRoles} other role${lead.otherRoles === 1 ? "" : "s"}`,
  ].filter(Boolean);

  return (
    <li className="grid gap-3 border-b border-border px-5 py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="grid min-w-0 flex-[1_1_18rem] gap-0.5">
          <div className="flex flex-wrap items-baseline gap-x-2.5">
            <Link
              href={`/companies/${c.id}`}
              className="text-base font-semibold underline-offset-4 hover:underline"
            >
              {c.name}
            </Link>
            {lead.isNew && (
              <span className="rounded-full bg-new-bg px-2 py-px text-xs font-medium text-new-fg">New</span>
            )}
          </div>
          {role ? (
            <a
              href={role.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline"
            >
              <span className="truncate">{role.title}</span>
              <ExternalLinkIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            </a>
          ) : (
            <p className="text-muted-foreground">
              {lead.otherRoles > 0
                ? `No matching role yet (${lead.otherRoles} other${lead.otherRoles === 1 ? "" : "s"})`
                : c.boardCheckedAt
                  ? "No open roles yet"
                  : "Job board not checked yet"}
            </p>
          )}
          {meta.length > 0 && <p className="text-[13px] text-muted-foreground">{meta.join(" · ")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lead.fit.reasoning.length > 0 && (
            <button
              type="button"
              aria-expanded={whyOpen}
              onClick={() => setWhyOpen((o) => !o)}
              className="inline-flex h-9 items-center gap-1 px-2 text-[13px] text-muted-foreground hover:text-foreground"
            >
              Why this fit
              <ChevronDownIcon className={cn("size-3.5 transition-transform", whyOpen && "rotate-180")} aria-hidden />
            </button>
          )}
          {lead.triage.state === "saved" ? (
            <span className="text-[13px] text-good">Saved</span>
          ) : (
            <TriageActions lead={lead} />
          )}
        </div>
      </div>
      {whyOpen && (
        <ul className="list-disc rounded-[10px] bg-muted/70 py-2.5 pr-4 pl-8 text-[13px] text-secondary-text">
          {lead.fit.reasoning.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
