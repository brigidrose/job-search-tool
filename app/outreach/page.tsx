"use client";

import Link from "next/link";
import { toast } from "sonner";
import { AddCompanyDialog } from "@/components/add-company-dialog";
import { FIT_ROW_EDGE, FitBadge } from "@/components/fit-badge";
import { formatDate, relativeDay } from "@/components/format";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useOutreach, useTracker, useUpdateOpportunity, useUpdateOutreach } from "@/lib/api";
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
        <Link href="/signals" className="underline underline-offset-4">
          Signals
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
            <TableHead>Profile</TableHead>
            <TableHead>Last outreach</TableHead>
            <TableHead>Next follow-up</TableHead>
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
              <TableCell className="text-muted-foreground">{r.profileName ?? "—"}</TableCell>
              <TableCell className="tabular-nums">{formatDate(r.lastOutreachAt)}</TableCell>
              <TableCell className="tabular-nums">
                {r.nextFollowUpAt ? `${formatDate(r.nextFollowUpAt)} (${relativeDay(r.nextFollowUpAt)})` : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function OutreachLog() {
  const { data: rows, isPending, error } = useOutreach();
  const update = useUpdateOutreach();
  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">Couldn&apos;t load outreach: {error.message}</p>;
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No outreach logged yet. Write a message from a company page and log it in one click.
      </p>
    );
  }
  return (
    <div className="overflow-hidden rounded-[12px] border border-border bg-card shadow-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Sent</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>To</TableHead>
            <TableHead>Channel</TableHead>
            <TableHead>Template</TableHead>
            <TableHead>Response</TableHead>
            <TableHead>Next follow-up</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="tabular-nums">{formatDate(r.sentAt)}</TableCell>
              <TableCell className="font-medium">
                <Link href={`/companies/${r.company.id}`} className="underline-offset-4 hover:underline">
                  {r.company.name}
                </Link>
              </TableCell>
              <TableCell className="max-w-48 whitespace-normal">{r.roleTitle ?? "—"}</TableCell>
              <TableCell>{r.contact?.name ?? "—"}</TableCell>
              <TableCell className="capitalize">{r.channel}</TableCell>
              <TableCell className="max-w-48 whitespace-normal">{r.template?.name ?? "—"}</TableCell>
              <TableCell>
                {r.responseAt ? (
                  <span>Replied {formatDate(r.responseAt)}</span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate({ id: r.id, responded: true }, { onError: (err) => toast.error(err.message) })
                    }
                  >
                    Got a reply
                  </Button>
                )}
              </TableCell>
              <TableCell className="tabular-nums">
                {r.nextFollowUpAt ? `${formatDate(r.nextFollowUpAt)} (${relativeDay(r.nextFollowUpAt)})` : "—"}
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
        <h1 className="text-2xl font-semibold">Outreach</h1>
        <div className="flex gap-2">
          <Button variant="outline" nativeButton={false} render={<a href="/api/export" download />}>
            Export CSV
          </Button>
          <AddCompanyDialog />
        </div>
      </div>
      <section className="grid gap-3 *:min-w-0">
        <h2 className="text-lg font-semibold">Tracked companies</h2>
        <Tracker />
      </section>
      <section className="grid gap-3 *:min-w-0">
        <h2 className="text-lg font-semibold">Messages sent</h2>
        <OutreachLog />
      </section>
    </div>
  );
}
