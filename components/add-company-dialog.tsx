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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAddCompany } from "@/lib/api";
import type { NewCompany } from "@/lib/types";
import { useControlledOpen, type ControlledOpen } from "@/lib/use-controlled-open";

const FIELDS: {
  name: keyof NewCompany;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
}[] = [
  { name: "name", label: "Company", required: true },
  { name: "roleTitle", label: "Role" },
  { name: "jobUrl", label: "Job URL", type: "url", placeholder: "https://" },
  { name: "location", label: "Location", placeholder: "Remote, Charlotte, NC, ..." },
  { name: "domain", label: "Company website", placeholder: "acme.com" },
  { name: "contactName", label: "Contact name" },
  { name: "contactEmail", label: "Contact email", type: "email" },
];

/** Adds a company by hand and saves it to the tracker, then opens its page. */
export function AddCompanyDialog(control: ControlledOpen = {}) {
  const router = useRouter();
  const { open, setOpen, showTrigger } = useControlledOpen(control);
  const [error, setError] = useState<string | null>(null);
  const add = useAddCompany();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(
      [...FIELDS.map((f) => f.name), "notes"].map((n) => [n, String(form.get(n) ?? "")]),
    ) as NewCompany;
    try {
      const { id } = await add.mutateAsync(input);
      toast.success(`Saved ${input.name} to your tracker`);
      setOpen(false);
      router.push(`/companies/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger && <DialogTrigger render={<Button variant="outline" />}>Add company</DialogTrigger>}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a company</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.name} className="grid gap-1.5">
                <Label htmlFor={`add-${f.name}`}>
                  {f.label}
                  {f.required && <span className="text-destructive">*</span>}
                </Label>
                <Input
                  id={`add-${f.name}`}
                  name={f.name}
                  type={f.type ?? "text"}
                  required={f.required}
                  placeholder={f.placeholder}
                />
              </div>
            ))}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="add-notes">Notes</Label>
            <Textarea id="add-notes" name="notes" rows={3} />
          </div>
          <p className="text-xs text-muted-foreground">
            If this company is already in ScoutReach, it&apos;s updated rather than added twice.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={add.isPending}>
              {add.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
