"use client";

import { AlertTriangleIcon } from "lucide-react";
import { toast } from "sonner";
import { formatDate } from "@/components/format";
import { Button } from "@/components/ui/button";
import { useCollectorStatus, useRunCollectors, useSession } from "@/lib/api";

/** Each source's last run, with failing sources flagged. Owners can run them now. */
export function CollectorStatus() {
  const { data: sources } = useCollectorStatus();
  const { data: session } = useSession();
  const run = useRunCollectors();
  if (!sources) return null;

  const flagged = sources.filter((s) => s.flagged);
  return (
    <details className="rounded-[12px] border border-border bg-card shadow-card p-3 text-sm" open={flagged.length > 0}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2">
        <span className="font-medium">Sources</span>
        {flagged.length > 0 ? (
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <AlertTriangleIcon className="size-3.5" aria-hidden />
            {flagged.map((s) => s.label).join(", ")} failing
          </span>
        ) : (
          <span className="text-muted-foreground">
            Checked daily: SEC filings, Hacker News, funding and leadership news, and the job boards of
            companies you watch or saved.
          </span>
        )}
      </summary>
      <ul className="mt-3 grid gap-1">
        {sources.map((s) => (
          <li key={s.key} className="flex flex-wrap gap-x-2">
            <span className={s.flagged ? "font-medium text-amber-700 dark:text-amber-400" : "font-medium"}>
              {s.label}
            </span>
            <span className="text-muted-foreground">
              {s.lastRunAt ? `last run ${formatDate(s.lastRunAt)}` : "not run yet"}
              {s.failingRuns > 0 && ` · ${s.failingRuns} failed run${s.failingRuns === 1 ? "" : "s"} in a row`}
              {s.lastError && ` · ${s.lastError}`}
            </span>
          </li>
        ))}
      </ul>
      {session?.isOwner && (
        <Button
          className="mt-3"
          size="sm"
          variant="outline"
          disabled={run.isPending}
          onClick={() => {
            const id = toast.loading("Checking every source…");
            run.mutate(undefined, {
              onSuccess: (r) => {
                const funded = "leadsAdded" in r.formd ? `${r.formd.leadsAdded} new funded companies, ` : "";
                const roles = r.discovery.lookups.newRoles + r.boards.newSignals;
                toast.success(
                  `${funded}${r.discovery.lookups.found} new job boards found, ${roles} new matching roles` +
                    (r.boards.unfinished ? ` (${r.boards.unfinished} boards left for the next run)` : ""),
                  { id },
                );
              },
              onError: (err) => toast.error(err.message, { id }),
            });
          }}
        >
          {run.isPending ? "Running…" : "Run now"}
        </Button>
      )}
    </details>
  );
}
