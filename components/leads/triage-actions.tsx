"use client";

import { useRouter } from "next/navigation";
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
/** Save, skip with a reason, or (for skipped leads) restore. */
export function TriageActions({ lead, size = "sm" }: { lead: LeadRow; size?: "sm" | "default" }) {
  const triage = useTriage();
  const router = useRouter();
  const [skipOpen, setSkipOpen] = useState(false);
  const [reason, setReason] = useState("");
  const companyId = lead.company.id;
  const name = lead.company.name;
  const onError = (err: Error) => toast.error(err.message);

  if (lead.triage.state === "skipped") {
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
            {
              onSuccess: () =>
                toast.success(`Saved ${name}. It's on Outreach now.`, {
                  action: { label: "Open Outreach", onClick: () => router.push("/outreach") },
                }),
              onError,
            },
          )
        }
      >
        Save
      </Button>
      <Button size={size} variant="outline" disabled={triage.isPending} onClick={() => setSkipOpen(true)}>
        Skip
      </Button>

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
