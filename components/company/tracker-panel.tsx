"use client";

import { toast } from "sonner";
import { badgeFor } from "@/lib/scoring";
import { formatDate } from "@/components/format";
import { FitReasons } from "@/components/leads/fit-reasons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpdateOpportunity } from "@/lib/api";
import { STATUSES, STATUS_LABELS, isStatus, type TrackerRow } from "@/lib/types";

/** The saved lead: its status, role, notes, and the snapshot taken at save. */
export function TrackerPanel({ tracker }: { tracker: TrackerRow }) {
  const update = useUpdateOpportunity();
  const s = tracker.snapshot;
  const onError = (err: Error) => toast.error(err.message);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>In your tracker</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Label htmlFor="tracker-status">Status</Label>
          <select
            id="tracker-status"
            className="h-8 rounded-md border bg-background px-2"
            value={tracker.status}
            onChange={(e) =>
              isStatus(e.target.value) &&
              update.mutate({ id: tracker.id, status: e.target.value }, { onError })
            }
          >
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground">
            Saved {formatDate(tracker.savedAt, { year: true })}
            {tracker.profileName && ` from "${tracker.profileName}"`}
          </span>
        </div>

        <FitReasons
          fit={{ score: tracker.fitScore, reasoning: tracker.reasons, badge: badgeFor(tracker.fitScore) }}
          note="Scored when saved. Later profile changes don't rewrite it."
        />

        {s && (
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
            {(
              [
                ["Role at save", s.title],
                ["Location", [s.locationType === "remote" ? "Remote" : s.locationType === "onsite" ? "On-site" : null, s.location].filter(Boolean).join(" · ")],
                ["Stage", s.stage],
                ["Company size", s.companySize],
                ["Salary", s.salary],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value || "Not known"}</dd>
              </div>
            ))}
          </dl>
        )}

        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            update.mutate(
              {
                id: tracker.id,
                roleTitle: String(form.get("roleTitle") ?? ""),
                jobUrl: String(form.get("jobUrl") ?? ""),
                notes: String(form.get("notes") ?? ""),
              },
              { onSuccess: () => toast.success("Saved"), onError },
            );
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="tracker-role">Role you&apos;re pursuing</Label>
              <Input id="tracker-role" name="roleTitle" defaultValue={tracker.roleTitle ?? ""} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tracker-url">Job URL</Label>
              <Input id="tracker-url" name="jobUrl" type="url" defaultValue={tracker.jobUrl ?? ""} placeholder="https://" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tracker-notes">Notes</Label>
            <Textarea id="tracker-notes" name="notes" rows={3} defaultValue={tracker.notes ?? ""} />
          </div>
          <Button type="submit" size="sm" variant="outline" className="w-fit" disabled={update.isPending}>
            Save details
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
