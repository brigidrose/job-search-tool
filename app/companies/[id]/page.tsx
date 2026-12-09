"use client";

import Link from "next/link";
import { use } from "react";
import { toast } from "sonner";
import { BoardPanel } from "@/components/company/board-panel";
import { Contacts } from "@/components/company/contacts";
import { DetailsEditor } from "@/components/company/details-editor";
import { OutreachComposer } from "@/components/company/outreach-composer";
import { OutreachHistory } from "@/components/company/outreach-history";
import { TrackerPanel } from "@/components/company/tracker-panel";
import { WhoToContact } from "@/components/company/who-to-contact";
import { CompanyResearch } from "@/components/company-research";
import { FitReasons } from "@/components/leads/fit-reasons";
import { SignalList } from "@/components/leads/signal-list";
import { TriageActions } from "@/components/leads/triage-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useCompany, useUpdateCompany } from "@/lib/api";

export default function CompanyPage({ params }: PageProps<"/companies/[id]">) {
  const { id } = use(params);
  const { data, isPending, error } = useCompany(id);
  const update = useUpdateCompany(id);

  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) {
    return (
      <div className="grid gap-4">
        <p className="text-sm text-destructive">{error.message}</p>
        <Link href="/leads" className="text-sm underline underline-offset-4">
          Back to leads
        </Link>
      </div>
    );
  }

  const { lead, tracker } = data;
  const c = lead.company;
  const postings = lead.signals.filter((s) => s.type === "board_posting");
  const news = lead.signals.filter((s) => s.type !== "board_posting");
  const facts = [c.location, c.stage && `${c.stage}${c.stageIsEstimate ? " (est.)" : ""}`, c.industry].filter(Boolean);

  return (
    <div className="grid gap-6 *:min-w-0">
      <Link href={tracker ? "/outreach" : "/leads"} className="text-sm text-muted-foreground hover:text-foreground">
        ← {tracker ? "Outreach" : "Leads"}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">{c.name}</h1>
            {lead.labels.map((label) => (
              <Badge key={label} variant="secondary">
                {label}
              </Badge>
            ))}
            {lead.triage.state === "skipped" && <Badge variant="outline">Skipped</Badge>}
          </div>
          {facts.length > 0 && <p className="text-sm text-muted-foreground">{facts.join(" · ")}</p>}
          <DetailsEditor company={c} />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Switch
              checked={c.remote}
              onCheckedChange={(remote) =>
                update.mutate({ remote }, { onError: (err) => toast.error(err.message) })
              }
            />
            Hires remotely
          </label>
        </div>
        <TriageActions lead={lead} size="default" />
      </div>

      {lead.triage.state === "skipped" && (
        <p className="text-sm text-muted-foreground">Skipped: {lead.triage.skippedReason}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2 *:min-w-0">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Signals</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {news.length > 0 ? (
              <SignalList signals={news} />
            ) : (
              <p className="text-sm text-muted-foreground">No funding, news or Hacker News posts yet.</p>
            )}
            <FitReasons
              fit={lead.fit}
              note={tracker ? "Current fit with your profile. The tracker keeps the score from when you saved it." : undefined}
            />
          </CardContent>
        </Card>
        <BoardPanel company={c} postings={postings} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 *:min-w-0">
        <WhoToContact lead={lead} contacts={data.contacts} />
        <Contacts company={c} contacts={data.contacts} />
        {tracker ? (
          <TrackerPanel tracker={tracker} />
        ) : (
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Not in your tracker</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Save this lead to track it. Logging outreach below saves it automatically.
            </CardContent>
          </Card>
        )}
      </div>

      <OutreachComposer key={`${c.id}-${data.contacts.length}`} detail={data} />
      {tracker && <OutreachHistory outreach={data.outreach} />}

      {data.principals.length > 0 && (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>People on the Form D filing</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1 text-sm">
            {data.principals.map((p) => (
              <p key={p.name}>
                {p.name} <span className="text-muted-foreground">· {p.relationships.join(", ")}</span>
              </p>
            ))}
            {data.phone && <p className="text-muted-foreground">Phone on the filing: {data.phone}</p>}
          </CardContent>
        </Card>
      )}

      <CompanyResearch
        companyId={c.id}
        companyName={c.name}
        research={data.research}
        researchFetchedAt={data.researchFetchedAt}
        newsQuery={data.newsQuery}
      />
    </div>
  );
}
