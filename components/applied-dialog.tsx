"use client";

import { CheckCircle2Icon, ExternalLinkIcon, SendIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { copyText } from "@/components/copy";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AppliedPreview } from "@/lib/applied";
import { usePreviewApplied, useRecordApplied, useTemplates, type AppliedResult } from "@/lib/api";
import { fillTemplate, firstName } from "@/lib/template-fields";
import { linkedinPeopleSearch } from "@/lib/titles";
import { useControlledOpen, type ControlledOpen } from "@/lib/use-controlled-open";

const FOLLOW_UP_DAYS = 3;

/**
 * "I just applied": paste the job link, check what ScoutReach read from it,
 * then record it. The last step shows who to look for, a draft note, and
 * the follow-up date it set.
 */
export function AppliedDialog({
  trigger = "outline",
  ...control
}: { trigger?: "outline" | "default" } & ControlledOpen) {
  const { open, setOpen, showTrigger } = useControlledOpen(control);
  const [link, setLink] = useState("");
  const [form, setForm] = useState<AppliedPreview | null>(null);
  const [done, setDone] = useState<AppliedResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const preview = usePreviewApplied();
  const record = useRecordApplied();

  function reset() {
    setLink("");
    setForm(null);
    setDone(null);
    setError(null);
  }

  async function read(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      setForm(await preview.mutateAsync(link.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that link");
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    setError(null);
    try {
      setDone(await record.mutateAsync({ ...form, followUpDays: FOLLOW_UP_DAYS }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save it");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      {showTrigger && (
        <DialogTrigger render={<Button variant={trigger} />}>
          <SendIcon aria-hidden />I just applied
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{done ? `Applied to ${done.companyName}` : "I applied somewhere"}</DialogTitle>
        </DialogHeader>

        {done ? (
          <AfterApplying result={done} role={form?.roleTitle ?? null} onClose={() => setOpen(false)} />
        ) : !form ? (
          <form onSubmit={read} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="applied-link">Link to the job</Label>
              <Input
                id="applied-link"
                type="url"
                required
                autoFocus
                placeholder="https://jobs.ashbyhq.com/acme/…"
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              ScoutReach reads the company and role from the link, records the application, and sets a
              follow-up for {FOLLOW_UP_DAYS} days from now.
            </p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="submit" disabled={preview.isPending}>
                {preview.isPending ? "Reading the link…" : "Next"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={save} className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              {form.source === "board"
                ? "Read from the company's job board. Fix anything that's off."
                : form.source === "page"
                  ? "Read from the job page, which can be rough. Check the company and role."
                  : "Couldn't read the page, so fill these in."}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="applied-company">
                  Company<span className="text-destructive">*</span>
                </Label>
                <Input
                  id="applied-company"
                  required
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="applied-role">Role</Label>
                <Input
                  id="applied-role"
                  value={form.roleTitle ?? ""}
                  onChange={(e) => setForm({ ...form, roleTitle: e.target.value || null })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="applied-location">Location</Label>
                <Input
                  id="applied-location"
                  value={form.location ?? ""}
                  onChange={(e) => setForm({ ...form, location: e.target.value || null })}
                />
              </div>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setForm(null)}>
                Back
              </Button>
              <Button type="submit" disabled={record.isPending}>
                {record.isPending ? "Saving…" : "Record application"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AfterApplying({ result, role, onClose }: { result: AppliedResult; role: string | null; onClose: () => void }) {
  const { data: templates } = useTemplates();
  const contact = result.contacts.find((c) => c.email) ?? result.contacts[0] ?? null;
  const template =
    templates?.find((t) => t.name.startsWith("Note after applying")) ??
    templates?.find((t) => t.name.startsWith("Follow-up after applying"));
  const draft = template
    ? fillTemplate(template.body, { company: result.companyName, role: role ?? "", contact: firstName(contact?.name) })
    : "";

  return (
    <div className="grid gap-4 text-sm">
      <p className="flex items-start gap-2">
        <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400" aria-hidden />
        Recorded as applied. Follow-up set for {result.followUpDays} days from now; it shows on Today when it&apos;s due.
      </p>

      <div className="grid gap-1.5">
        <p className="font-medium">Who to look for</p>
        <p className="text-xs text-muted-foreground">
          {result.lookFor.function
            ? `${result.lookFor.function} roles are usually hired by these people.`
            : "Usually the hiring manager, or a founder at a small company."}{" "}
          Each link opens a LinkedIn search.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {result.lookFor.titles.slice(0, 5).map((t) => (
            <a
              key={t}
              href={linkedinPeopleSearch(result.companyName, t)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted"
            >
              {t}
              <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden />
            </a>
          ))}
        </div>
        {contact && (
          <p className="text-xs text-muted-foreground">
            Already on file: {contact.name}
            {contact.title && `, ${contact.title}`}
          </p>
        )}
      </div>

      {draft && (
        <div className="grid gap-1.5">
          <Label htmlFor="applied-draft">Draft note</Label>
          <Textarea id="applied-draft" rows={8} defaultValue={draft} />
          <p className="text-xs text-muted-foreground">
            Replace any {"{{contact}}"} left blank once you&apos;ve picked the person.
          </p>
        </div>
      )}

      <DialogFooter>
        {draft && (
          <Button
            variant="outline"
            onClick={() => {
              const text = (document.getElementById("applied-draft") as HTMLTextAreaElement | null)?.value ?? draft;
              void copyText(text, "Draft copied");
            }}
          >
            Copy draft
          </Button>
        )}
        <Button render={<Link href={`/companies/${result.companyId}#outreach`} />} onClick={() => {
          toast.dismiss();
          onClose();
        }}>
          Open company page
        </Button>
      </DialogFooter>
    </div>
  );
}
