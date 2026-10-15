"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTriage } from "@/lib/api";
import type { LeadRow } from "@/lib/types";

const SKIP_REASONS = ["Wrong location", "Wrong stage", "Role isn't a fit", "Company isn't a fit", "Already applied"];
const SNOOZE_OPTIONS = [
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 30, label: "1 month" },
];

/** Save, skip with a reason, snooze, or (for skipped/snoozed leads) restore. */
export function TriageActions({ lead, size = "sm" }: { lead: LeadRow; size?: "sm" | "default" }) {
  const triage = useTriage();
  const [skipOpen, setSkipOpen] = useState(false);
  const [reason, setReason] = useState("");
  const companyId = lead.company.id;
  const name = lead.company.name;
  const onError = (err: Error) => toast.error(err.message);

  if (lead.triage.state === "skipped" || lead.triage.state === "snoozed") {
    return (
      <Button
        size={size}
        variant="outline"
        disabled={triage.isPending}
        onClick={() =>
          triage.mutate(
            { companyId, action: "restore" },
            { onSuccess: () => toast.success(`${name} is back in the feed`), onError },
          )
        }
      >
        Restore
      </Button>
    );
  }
  if (lead.triage.state === "saved") return null;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size={size}
        disabled={triage.isPending}
        onClick={() =>
          triage.mutate(
            { companyId, action: "save" },
            { onSuccess: () => toast.success(`Saved ${name} to your tracker`), onError },
          )
        }
      >
        Save
      </Button>
      <Button size={size} variant="outline" disabled={triage.isPending} onClick={() => setSkipOpen(true)}>
        Skip
      </Button>
      <select
        aria-label={`Snooze ${name}`}
        className="h-7 rounded-md border bg-background px-2 text-xs text-muted-foreground"
        value=""
        disabled={triage.isPending}
        onChange={(e) =>
          triage.mutate(
            { companyId, action: "snooze", days: Number(e.target.value) },
            { onSuccess: () => toast.success(`Snoozed ${name}`), onError },
          )
        }
      >
        <option value="" disabled>
          Snooze…
        </option>
        {SNOOZE_OPTIONS.map((o) => (
          <option key={o.days} value={o.days}>
            {o.label}
          </option>
        ))}
      </select>

      <Dialog open={skipOpen} onOpenChange={setSkipOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Skip {name}?</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              triage.mutate(
                { companyId, action: "skip", reason },
                {
                  onSuccess: () => {
                    setSkipOpen(false);
                    setReason("");
                    toast.success(`Skipped ${name}`);
                  },
                  onError,
                },
              );
            }}
          >
            <div className="flex flex-wrap gap-1.5">
              {SKIP_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`skip-${companyId}`}>Reason (kept with the lead)</Label>
              <Input
                id={`skip-${companyId}`}
                value={reason}
                maxLength={300}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={triage.isPending}>
                Skip lead
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
