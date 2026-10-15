"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCompany, useDeleteTemplate, useSaveTemplate, useTemplates, useTracker } from "@/lib/api";
import {
  fillTemplate,
  firstName,
  primarySignal,
  signalPhrase,
  TOKEN_HELP,
  TOKENS,
  type TemplateFields,
} from "@/lib/template-fields";
import { cn } from "@/lib/utils";
import type { Template } from "@/lib/types";

const EMPTY: Omit<Template, "id"> = { name: "", category: "General", subject: "", body: "" };

/** Fields for the preview, from a tracked company's real data. */
function usePreviewFields(companyId: string | null): Partial<TemplateFields> {
  const { data } = useCompany(companyId ?? "");
  if (!companyId || !data) return {};
  const contact = data.contacts.find((c) => c.emailStatus !== "none") ?? data.contacts[0];
  return {
    company: data.lead.company.name,
    role: data.tracker?.roleTitle ?? data.lead.signals.find((s) => s.type === "board_posting")?.title ?? "",
    contact: firstName(contact?.name),
    signal: signalPhrase(primarySignal(data.lead.signals)),
  };
}

function Preview({ draft }: { draft: Omit<Template, "id"> }) {
  const { data: tracker } = useTracker();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const fields = usePreviewFields(companyId);

  // Unfilled tokens are highlighted so it's clear what still needs a value.
  const render = (text: string) =>
    fillTemplate(text, fields)
      .split(/(\{\{\s*\w+\s*\}\})/g)
      .map((part, i) =>
        /^\{\{/.test(part) ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
            {part}
          </mark>
        ) : (
          part
        ),
      );

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Preview</CardTitle>
        <select
          aria-label="Preview with a tracked company"
          className="h-8 max-w-64 rounded-md border bg-background px-2 text-sm"
          value={companyId ?? ""}
          onChange={(e) => setCompanyId(e.target.value || null)}
        >
          <option value="">Fill with a tracked company…</option>
          {tracker?.map((r) => (
            <option key={r.company.id} value={r.company.id}>
              {r.company.name}
            </option>
          ))}
        </select>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {draft.subject && <p className="font-medium">{render(draft.subject)}</p>}
        <p className="whitespace-pre-wrap leading-relaxed">{render(draft.body)}</p>
      </CardContent>
    </Card>
  );
}

function Editor({ template, onSaved }: { template: Template | null; onSaved: (id: string) => void }) {
  const save = useSaveTemplate();
  const remove = useDeleteTemplate();
  const [draft, setDraft] = useState<Omit<Template, "id">>(template ?? EMPTY);
  const set = (key: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <div className="grid gap-6 *:min-w-0">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>{template ? "Edit template" : "New template"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(
                { id: template?.id, ...draft, subject: draft.subject || null },
                {
                  onSuccess: (saved) => {
                    toast.success("Template saved");
                    onSaved(saved.id);
                  },
                  onError: (err) => toast.error(err.message),
                },
              );
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="tpl-name">Name</Label>
                <Input id="tpl-name" required maxLength={120} value={draft.name} onChange={set("name")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="tpl-category">Category</Label>
                <Input id="tpl-category" maxLength={60} value={draft.category} onChange={set("category")} />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tpl-subject">Email subject</Label>
              <Input id="tpl-subject" maxLength={200} value={draft.subject ?? ""} onChange={set("subject")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="tpl-body">Message</Label>
              <Textarea id="tpl-body" required rows={12} value={draft.body} onChange={set("body")} />
            </div>
            <ul className="grid gap-0.5 text-xs text-muted-foreground">
              {TOKENS.map((t) => (
                <li key={t}>
                  <code className="text-foreground">{`{{${t}}}`}</code> {TOKEN_HELP[t]}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save template"}
              </Button>
              {template && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(template.id, {
                      onSuccess: () => {
                        toast.success("Template deleted");
                        onSaved("");
                      },
                      onError: (err) => toast.error(err.message),
                    })
                  }
                >
                  Delete
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      <Preview draft={draft} />
    </div>
  );
}

export default function TemplatesPage() {
  const { data: templates, isPending, error } = useTemplates();
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);

  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) return <p className="text-sm text-destructive">Couldn&apos;t load templates: {error.message}</p>;

  const selected =
    selectedId === "new" ? null : (templates.find((t) => t.id === selectedId) ?? templates[0] ?? null);

  return (
    <div className="grid gap-6 *:min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Templates</h1>
        <Button variant="outline" onClick={() => setSelectedId("new")}>
          New template
        </Button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[260px_1fr] *:min-w-0">
        <ul className="grid content-start gap-2">
          {templates.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={cn(
                  "w-full rounded-lg border p-3 text-left transition-colors hover:bg-muted",
                  selectedId !== "new" && selected?.id === t.id && "border-foreground/30 bg-muted",
                )}
              >
                <div className="text-sm font-medium">{t.name}</div>
                <Badge variant="secondary" className="mt-1">
                  {t.category}
                </Badge>
              </button>
            </li>
          ))}
        </ul>
        {/* Remount the editor when switching templates so the draft resets. */}
        <Editor
          key={selectedId === "new" ? "new" : (selected?.id ?? "none")}
          template={selected}
          onSaved={(id) => setSelectedId(id || null)}
        />
      </div>
    </div>
  );
}
