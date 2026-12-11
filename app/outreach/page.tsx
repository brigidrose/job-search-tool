"use client";

import Link from "next/link";
import { toast } from "sonner";
import { AddCompanyDialog } from "@/components/add-company-dialog";
import { FIT_ROW_EDGE, FitBadge } from "@/components/fit-badge";
import { formatDate } from "@/components/format";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTracker, useUpdateOpportunity } from "@/lib/api";
import { STATUSES, STATUS_LABELS, isStatus, type TrackerRow } from "@/lib/types";

function StatusSelect({ row }: { row: TrackerRow }) {
  const update = useUpdateOpportunity();
  return (
    <select
      aria-label={`Status for ${row.company.name}`}
      className="h-8 rounded-md border bg-background px-2 text-sm"
      value={row.status}
      onChange={(e) =>
        isStatus(e.target.value) &&
        update.mutate(
          { id: row.id, status: e.target.value },
          { onError: (err) => toast.error(err.message) },
        )
      }
    >
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABELS[s]}
        </option>
      ))}
    </select>
  );
}

function Tracker() {
  const { data: rows, isPending, error } = useTracker();
  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">Couldn&apos;t load the tracker: {error.message}</p>;
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        Nothing saved yet. Save leads from{" "}
        <Link href="/leads" className="underline underline-offset-4">
          Leads
        </Link>{" "}
        or add a company.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-card shadow-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fit</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last update</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className={`border-l-[6px] ${FIT_ROW_EDGE[r.badge]}`}>
                <FitBadge fit={{ score: r.fitScore, badge: r.badge, reasoning: r.reasons }} />
              </TableCell>
              <TableCell className="font-medium">
                <Link href={`/companies/${r.company.id}`} className="underline-offset-4 hover:underline">
                  {r.company.name}
                </Link>
              </TableCell>
              <TableCell className="max-w-56 whitespace-normal">{r.roleTitle ?? "—"}</TableCell>
              <TableCell>
                <StatusSelect row={r} />
              </TableCell>
              <TableCell>
                {r.lastUpdate ? (
                  <span>
                    {r.lastUpdate.text}{" "}
                    <span className="text-muted-foreground tabular-nums">· {formatDate(r.lastUpdate.at)}</span>
                  </span>
                ) : (
                  "—"
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function OutreachPage() {
  return (
    <div className="grid gap-6 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Outreach</h1>
          <p className="text-sm text-muted-foreground">
            Companies you&apos;re tracking. Change a status here; reminders to follow up show on Today.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" nativeButton={false} render={<a href="/api/export" download />}>
            Export CSV
          </Button>
          <AddCompanyDialog />
        </div>
      </div>
      <Tracker />
    </div>
  );
}
