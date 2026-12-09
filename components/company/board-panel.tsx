"use client";

import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatDate } from "@/components/format";
import { SignalList } from "@/components/leads/signal-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useCheckBoard, useUpdateCompany } from "@/lib/api";
import type { CompanySummary, SignalItem } from "@/lib/types";

const PROVIDERS = [
  { value: "greenhouse", label: "Greenhouse" },
  { value: "lever", label: "Lever" },
  { value: "ashby", label: "Ashby" },
  { value: "workable", label: "Workable" },
  { value: "smartrecruiters", label: "SmartRecruiters" },
];

/**
 * The company's job board: roles that match the profile first, then the
 * rest folded away, then roles that have closed. A board found by name is
 * only a guess until confirmed here.
 */
export function BoardPanel({ company, postings }: { company: CompanySummary; postings: SignalItem[] }) {
  const check = useCheckBoard(company.id);
  const update = useUpdateCompany(company.id);
  const [editing, setEditing] = useState(false);
  const label = PROVIDERS.find((p) => p.value === company.boardProvider)?.label;
  const matching = postings.filter((s) => s.matches && !s.closedAt);
  const other = postings.filter((s) => !s.matches && !s.closedAt);
  const closed = postings.filter((s) => s.closedAt);

  function runCheck() {
    check.mutate(undefined, {
      onSuccess: (r) =>
        toast.success(
          r.found
            ? `${r.openRoles} open roles, ${r.newSignals} new matching`
            : "No public job board found under this company's name",
        ),
      onError: (err) => toast.error(err.message),
    });
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Open roles</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {company.boardProvider ? (
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={company.boardUrl ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-4"
            >
              {label} board: {company.boardSlug} <ExternalLinkIcon className="size-3" aria-hidden />
            </a>
            {company.boardConfirmed ? (
              <Badge variant="secondary">Confirmed</Badge>
            ) : (
              <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
                Guessed from the name
              </Badge>
            )}
            <span className="text-muted-foreground">
              {company.openRoles ?? 0} open roles · checked {formatDate(company.boardCheckedAt)}
            </span>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {company.boardCheckedAt
              ? `No public job board found (checked ${formatDate(company.boardCheckedAt)}). Funded companies often post roles a few weeks after raising.`
              : "Job board not checked yet. Saved companies are checked daily."}
          </p>
        )}
        {company.boardProvider && !company.boardConfirmed && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            This board was matched on the company name only. Open it and confirm it&apos;s the right company.
          </p>
        )}

        {matching.length > 0 ? (
          <SignalList signals={matching} />
        ) : (
          (company.boardProvider || other.length > 0) && (
            <p className="text-muted-foreground">No open roles match your profile&apos;s titles.</p>
          )
        )}
        {other.length > 0 && (
          <details className="grid gap-2">
            <summary className="cursor-pointer text-muted-foreground">
              Other roles here ({other.length})
            </summary>
            <div className="mt-2">
              <SignalList signals={other} />
            </div>
          </details>
        )}
        {closed.length > 0 && (
          <details className="grid gap-2">
            <summary className="cursor-pointer text-muted-foreground">Closed roles ({closed.length})</summary>
            <div className="mt-2">
              <SignalList signals={closed} />
            </div>
          </details>
        )}
        {company.careersUrl && (
          <a
            href={company.careersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1 text-muted-foreground underline underline-offset-4"
          >
            Careers page <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        )}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={check.isPending} onClick={runCheck}>
            {check.isPending ? "Checking…" : company.boardProvider ? "Check now" : "Find board"}
          </Button>
          {company.boardProvider && !company.boardConfirmed && (
            <Button
              size="sm"
              variant="outline"
              disabled={update.isPending}
              onClick={() => update.mutate({ boardConfirmed: true }, { onSuccess: () => toast.success("Board confirmed") })}
            >
              It&apos;s the right company
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setEditing((e) => !e)}>
            {editing ? "Cancel" : company.boardProvider ? "Change board" : "Set board"}
          </Button>
          {company.boardProvider && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                update.mutate({ boardProvider: null, boardSlug: null }, { onSuccess: () => toast.success("Board removed") })
              }
            >
              Not this company
            </Button>
          )}
        </div>

        {editing && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              update.mutate(
                { boardProvider: String(form.get("provider")), boardSlug: String(form.get("slug") ?? "") },
                {
                  onSuccess: () => {
                    setEditing(false);
                    runCheck();
                  },
                  onError: (err) => toast.error(err.message),
                },
              );
            }}
          >
            <select
              name="provider"
              defaultValue={company.boardProvider ?? "greenhouse"}
              aria-label="Board provider"
              className="h-8 rounded-md border bg-background px-2 text-sm"
            >
              {PROVIDERS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <Input
              name="slug"
              required
              defaultValue={company.boardSlug ?? ""}
              placeholder="board name, e.g. acme"
              aria-label="Board name in the job board's URL"
              className="h-8 w-48"
            />
            <Button size="sm" type="submit">
              Save and check
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
