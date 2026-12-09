"use client";

import { useState } from "react";
import { toast } from "sonner";
import { copyText } from "@/components/copy";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLogOutreach, useTemplates } from "@/lib/api";
import { fillTemplate, firstName, primarySignal, signalPhrase } from "@/lib/template-fields";
import type { Channel, CompanyDetail, ContactItem, Template } from "@/lib/types";

function defaultTemplate(templates: Template[], hasRole: boolean, applied: boolean) {
  // After applying: a note to the hiring manager. Funded companies with no
  // roles yet get the network-first template.
  const preferred = applied ? ["Note after applying", "Follow-up after applying"] : [hasRole ? "Cold outreach" : "Congratulate"];
  for (const name of preferred) {
    const match = templates.find((t) => t.name.startsWith(name));
    if (match) return match;
  }
  return templates[0];
}

function defaultContact(contacts: ContactItem[]) {
  return (
    contacts.find((c) => c.emailStatus === "verified") ??
    contacts.find((c) => c.email) ??
    contacts[0] ??
    null
  );
}

/**
 * Writes a message from a template with the company, role, contact, and
 * signal filled in. Copying it or opening a draft is followed by a one-click
 * "log it" step, which records the outreach and sets a follow-up date.
 */
export function OutreachComposer({ detail }: { detail: CompanyDetail }) {
  const { data: templates } = useTemplates();
  const log = useLogOutreach();
  const { lead, contacts, tracker } = detail;
  const signal = primarySignal(lead.signals);
  const hasRole = !!lead.bestRole;
  const applied = tracker?.status === "applied" && !detail.outreach.length;

  const [contactId, setContactId] = useState<string | null>(() => defaultContact(contacts)?.id ?? null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel>("email");
  const [edited, setEdited] = useState<{ subject: string; body: string } | null>(null);
  const [awaitingLog, setAwaitingLog] = useState(false);
  const [followUpDays, setFollowUpDays] = useState(7);

  if (!templates) return null;
  const template = templates.find((t) => t.id === templateId) ?? defaultTemplate(templates, hasRole, applied);
  const contact = contacts.find((c) => c.id === contactId) ?? null;

  const fields = {
    company: lead.company.name,
    role:
      tracker?.roleTitle ??
      tracker?.snapshot?.title ??
      lead.bestRole?.title ??
      "",
    contact: firstName(contact?.name),
    signal: signalPhrase(signal),
  };
  const filled = {
    subject: template ? fillTemplate(template.subject ?? "", fields) : "",
    body: template ? fillTemplate(template.body, fields) : "",
  };
  const message = edited ?? filled;
  const unfilled = /\{\{\w+\}\}/.test(message.body);

  function resetEdits() {
    setEdited(null);
    setAwaitingLog(false);
  }

  async function copy() {
    // Ask to log even if the copy failed; the user may copy by hand.
    setAwaitingLog(true);
    await copyText(message.body, "Message copied");
  }

  const mailto =
    contact?.email &&
    `mailto:${contact.email}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`;

  function logIt() {
    log.mutate(
      {
        companyId: lead.company.id,
        contactId,
        templateId: template?.id ?? null,
        channel,
        followUpDays,
      },
      {
        onSuccess: () => {
          setAwaitingLog(false);
          toast.success(`Logged. Follow-up ${followUpDays ? `in ${followUpDays} days` : "not set"}`);
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  const select = "h-8 w-full rounded-md border bg-background px-2 text-sm";

  return (
    <Card className="min-w-0" id="outreach">
      <CardHeader>
        <CardTitle>Write outreach</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="compose-contact">To</Label>
            <select
              id="compose-contact"
              className={select}
              value={contactId ?? ""}
              onChange={(e) => {
                setContactId(e.target.value || null);
                resetEdits();
              }}
            >
              <option value="">No contact yet</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.emailStatus === "guessed" ? " (guessed email)" : c.emailStatus === "none" ? " (no email)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="compose-template">Template</Label>
            <select
              id="compose-template"
              className={select}
              value={template?.id ?? ""}
              onChange={(e) => {
                setTemplateId(e.target.value);
                resetEdits();
              }}
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="compose-channel">Channel</Label>
            <select
              id="compose-channel"
              className={select}
              value={channel}
              onChange={(e) => setChannel(e.target.value as Channel)}
            >
              <option value="email">Email</option>
              <option value="linkedin">LinkedIn</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        {fields.signal && (
          <p className="text-xs text-muted-foreground">
            Signal line: <span className="font-medium text-foreground">{fields.signal}</span>
          </p>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="compose-subject">Subject</Label>
          <Input
            id="compose-subject"
            value={message.subject}
            onChange={(e) => setEdited({ ...message, subject: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="compose-body">Message</Label>
          <Textarea
            id="compose-body"
            rows={10}
            value={message.body}
            onChange={(e) => setEdited({ ...message, body: e.target.value })}
          />
          {unfilled && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Some {"{{fields}}"} are still blank. Fill them in before sending.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={copy}>
            Copy message
          </Button>
          {channel === "email" &&
            (mailto ? (
              <Button
                nativeButton={false}
                render={<a href={mailto} onClick={() => setAwaitingLog(true)} />}
              >
                Open email draft
              </Button>
            ) : (
              <span className="self-center text-xs text-muted-foreground">
                Add an email to the contact to open a draft.
              </span>
            ))}
        </div>
        {channel === "email" && contact?.emailStatus === "guessed" && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {contact.email} is a guess. Confirm the address before you send.
          </p>
        )}

        {/* One click to log after sending; the follow-up date is set with it. */}
        {awaitingLog && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-muted/50 p-3 text-sm">
            <span>Sent it?</span>
            <Button size="sm" disabled={log.isPending} onClick={logIt}>
              {log.isPending ? "Logging…" : "Log outreach"}
            </Button>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              Follow up in
              <Input
                type="number"
                min={0}
                max={90}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                className="h-7 w-16"
                aria-label="Follow-up in days"
              />
              days
            </label>
            <button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setAwaitingLog(false)}>
              Not yet
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
