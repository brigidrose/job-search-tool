"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateCompany } from "@/lib/api";
import { STAGE_OPTIONS } from "@/lib/search-profile";
import type { CompanySummary } from "@/lib/types";

/**
 * Location and stage by hand, for companies no source describes. A stage set
 * here replaces the estimate from the raise size.
 */
export function DetailsEditor({ company }: { company: CompanySummary }) {
  const update = useUpdateCompany(company.id);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button className="w-fit text-xs text-muted-foreground underline underline-offset-4" onClick={() => setOpen(true)}>
        Edit location or stage
      </button>
    );
  }
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const stage = String(form.get("stage") ?? "");
        update.mutate(
          {
            city: String(form.get("city") ?? ""),
            state: String(form.get("state") ?? "").toUpperCase(),
            ...(stage !== (company.stage ?? "") && { stage: stage || null }),
          },
          {
            onSuccess: () => {
              setOpen(false);
              toast.success("Details saved");
            },
            onError: (err) => toast.error(err.message),
          },
        );
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor="detail-city" className="text-xs">City</Label>
        <Input id="detail-city" name="city" defaultValue={company.city ?? ""} className="h-8 w-40" />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="detail-state" className="text-xs">State</Label>
        <Input id="detail-state" name="state" defaultValue={company.state ?? ""} maxLength={2} placeholder="NC" className="h-8 w-16" />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="detail-stage" className="text-xs">Stage</Label>
        <select
          id="detail-stage"
          name="stage"
          defaultValue={company.stage ?? ""}
          className="h-8 rounded-md border bg-background px-2 text-sm"
        >
          <option value="">Unknown</option>
          {/* Keep an estimated label like "Series B+" selectable as-is. */}
          {company.stage && !STAGE_OPTIONS.includes(company.stage) && (
            <option value={company.stage}>{company.stage} (est.)</option>
          )}
          {STAGE_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" size="sm" disabled={update.isPending}>
        Save
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
        Cancel
      </Button>
    </form>
  );
}
