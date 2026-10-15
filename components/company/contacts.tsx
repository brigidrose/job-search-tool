"use client";

import { CheckCircle2Icon, CircleHelpIcon, ExternalLinkIcon, MailXIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAddContact, useDeleteContact, useUpdateCompany, useUpdateContact } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { CompanySummary, ContactItem } from "@/lib/types";

/** Verified and guessed emails look different and say what they are. */
function EmailLine({ contact }: { contact: ContactItem }) {
  if (contact.emailStatus === "verified" && contact.email) {
    return (
      <span className="inline-flex items-center gap-1 text-sm">
        <CheckCircle2Icon className="size-3.5 text-green-700 dark:text-green-400" aria-hidden />
        <span className="font-mono">{contact.email}</span>
        <span className="text-xs text-green-700 dark:text-green-400">Verified</span>
      </span>
    );
  }
  if (contact.emailStatus === "guessed" && contact.email) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1 text-sm">
        <CircleHelpIcon className="size-3.5 text-amber-700 dark:text-amber-400" aria-hidden />
        <span className="rounded border border-dashed border-amber-500 px-1 font-mono text-muted-foreground">
          {contact.email}
        </span>
        <span className="text-xs text-amber-700 dark:text-amber-400">Guessed from a name pattern. Verify before sending</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <MailXIcon className="size-3.5" aria-hidden />
      No email found
    </span>
  );
}

function linkedinSearch(company: string, title: string | null) {
  const q = encodeURIComponent(`${company} ${title ?? "hiring manager"}`);
  return `https://www.linkedin.com/search/results/people/?keywords=${q}`;
}

function ContactCard({ contact, company }: { contact: ContactItem; company: CompanySummary }) {
  const update = useUpdateContact();
  const remove = useDeleteContact();
  const [editing, setEditing] = useState(false);

  return (
    <li className="grid gap-1.5 rounded-lg border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="font-medium">{contact.name}</span>
          {contact.title && <span className="text-sm text-muted-foreground"> · {contact.title}</span>}
        </div>
        <div className="flex gap-3 text-xs">
          <button className="text-muted-foreground hover:text-foreground" onClick={() => setEditing((e) => !e)}>
            {editing ? "Cancel" : "Edit"}
          </button>
          <button
            className="text-muted-foreground hover:text-destructive"
            onClick={() =>
              remove.mutate(contact.id, {
                onSuccess: () => toast.success(`Removed ${contact.name}`),
                onError: (err) => toast.error(err.message),
              })
            }
          >
            Remove
          </button>
        </div>
      </div>
      {contact.reason && <p className="text-xs text-muted-foreground">Why: {contact.reason}</p>}
      <EmailLine contact={contact} />
      <div className="flex flex-wrap gap-3 text-xs">
        {contact.linkedinUrl && (
          <a href={contact.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
            LinkedIn profile <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
        )}
        <a
          href={linkedinSearch(company.name, contact.title)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-muted-foreground underline underline-offset-4"
        >
          Search LinkedIn <ExternalLinkIcon className="size-3" aria-hidden />
        </a>
      </div>
      {editing && (
        <form
          className="mt-1 grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            update.mutate(
              {
                id: contact.id,
                title: String(form.get("title") ?? ""),
                email: String(form.get("email") ?? ""),
                linkedinUrl: String(form.get("linkedinUrl") ?? ""),
              },
              {
                onSuccess: () => {
                  setEditing(false);
                  toast.success("Contact updated");
                },
                onError: (err) => toast.error(err.message),
              },
            );
          }}
        >
          <Input name="title" defaultValue={contact.title ?? ""} placeholder="Title" aria-label="Title" />
          <Input
            name="email"
            type="email"
            // A guess isn't pre-filled: typing an address marks it verified.
            defaultValue={contact.emailStatus === "verified" ? (contact.email ?? "") : ""}
            placeholder="Email you've confirmed"
            aria-label="Verified email"
          />
          <Input
            name="linkedinUrl"
            type="url"
            defaultValue={contact.linkedinUrl ?? ""}
            placeholder="https://www.linkedin.com/in/…"
            aria-label="LinkedIn profile URL"
            className="sm:col-span-2"
          />
          <Button type="submit" size="sm" disabled={update.isPending} className="w-fit">
            Save contact
          </Button>
        </form>
      )}
    </li>
  );
}

function DomainCheck({ company }: { company: CompanySummary }) {
  const update = useUpdateCompany(company.id);
  const status =
    company.mailDomainOk === true
      ? { text: "accepts mail, so name-pattern guesses are shown", tone: "text-green-700 dark:text-green-400" }
      : company.mailDomainOk === false
        ? { text: "has no mail records, so no emails are guessed", tone: "text-amber-700 dark:text-amber-400" }
        : { text: "not checked", tone: "text-muted-foreground" };

  return (
    <form
      className="grid gap-1.5 rounded-lg bg-muted/50 p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        const domain = String(new FormData(e.currentTarget).get("domain") ?? "");
        update.mutate(
          { domain },
          { onSuccess: () => toast.success("Domain checked"), onError: (err) => toast.error(err.message) },
        );
      }}
    >
      <p>
        {company.domain ? (
          <>
            Email domain <span className="font-mono">{company.domain}</span>{" "}
            <span className={status.tone}>{status.text}</span>.
          </>
        ) : (
          <span className="text-muted-foreground">No email domain known, so no emails are guessed.</span>
        )}
      </p>
      <div className="flex max-w-md gap-2">
        <Input
          name="domain"
          key={company.domain ?? ""}
          defaultValue={company.domain ?? ""}
          placeholder="acme.com"
          aria-label="Company email domain"
        />
        <Button type="submit" variant="outline" size="sm" disabled={update.isPending}>
          {update.isPending ? "Checking…" : "Check"}
        </Button>
      </div>
    </form>
  );
}

function AddContactForm({ companyId }: { companyId: string }) {
  const add = useAddContact(companyId);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)}>
        Add contact
      </Button>
    );
  }
  return (
    <form
      className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        add.mutate(
          {
            name: String(form.get("name") ?? ""),
            title: String(form.get("title") ?? ""),
            email: String(form.get("email") ?? ""),
            linkedinUrl: String(form.get("linkedinUrl") ?? ""),
          },
          {
            onSuccess: () => {
              setOpen(false);
              toast.success("Contact added");
            },
            onError: (err) => toast.error(err.message),
          },
        );
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="new-contact-name">Name*</Label>
        <Input id="new-contact-name" name="name" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-contact-title">Title</Label>
        <Input id="new-contact-title" name="title" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-contact-email">Email (marked verified)</Label>
        <Input id="new-contact-email" name="email" type="email" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-contact-li">LinkedIn profile URL</Label>
        <Input id="new-contact-li" name="linkedinUrl" type="url" placeholder="https://" />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={add.isPending}>
          Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function Contacts({ company, contacts }: { company: CompanySummary; contacts: ContactItem[] }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Contacts</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <DomainCheck company={company} />
        {contacts.length === 0 ? (
          <p className={cn("text-sm text-muted-foreground")}>
            No contact found yet. Add one, or{" "}
            <a
              href={linkedinSearch(company.name, null)}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              search LinkedIn for people at {company.name}
            </a>
            .
          </p>
        ) : (
          <ul className="grid gap-2">
            {contacts.map((c) => (
              <ContactCard key={c.id} contact={c} company={company} />
            ))}
          </ul>
        )}
        <AddContactForm companyId={company.id} />
      </CardContent>
    </Card>
  );
}
