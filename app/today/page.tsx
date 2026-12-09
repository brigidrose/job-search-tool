"use client";

import { CheckCircle2Icon, ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { AppliedDialog } from "@/components/applied-dialog";
import { formatDate, relativeDay } from "@/components/format";
import { LeadRow } from "@/components/leads/lead-row";
import { Button } from "@/components/ui/button";
import { useLogOutreach, useToday, useUpdateOpportunity, useUpdateOutreach } from "@/lib/api";
import type { TodayContact, TodayFollowUp } from "@/lib/leads";
import { signalPhrase } from "@/lib/template-fields";
import { linkedinPeopleSearch } from "@/lib/titles";

const SNOOZE_DAYS = 3;

/**
 * The daily page: the best new leads, people to write to at saved
 * companies, then follow-ups that are due. When all three are empty, the
 * page says so, so there's a clear end to the day's list.
 */
export default function TodayPage() {
  const { data, isPending, error } = useToday();
  const done = data && data.newLeads.length === 0 && data.contacts.length === 0 && data.followUps.length === 0;

  return (
    <div className="grid gap-8 *:min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Today</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `New since ${formatDate(data.since)}, plus who to write to and what's due.` : "What needs you today."}
          </p>
        </div>
        <AppliedDialog />
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load Today: {error.message}</p>
      ) : done ? (
        <div className="grid justify-items-center gap-2 rounded-[12px] border border-dashed p-10 text-center">
          <CheckCircle2Icon className="size-8 text-green-700 dark:text-green-400" aria-hidden />
          <p className="font-medium">You&apos;re done for today.</p>
          <p className="text-sm text-muted-foreground">
            No new strong leads, nobody waiting on a note, and no follow-ups due.{" "}
            <Link href="/leads" className="underline underline-offset-4">
              Browse all leads
            </Link>
          </p>
        </div>
      ) : (
        <>
          <Section
            title="Best new leads"
            count={data.newLeads.length}
            empty="No new strong leads since your last visit."
            more={
              data.moreNewLeads > 0 && (
                <Link href="/leads" className="text-sm underline underline-offset-4">
                  {data.moreNewLeads} more new this week
                </Link>
              )
            }
          >
            {data.newLeads.length > 0 && (
              <ul className="rounded-[12px] border border-border bg-card px-3 shadow-card">
                {data.newLeads.map((lead) => (
                  <LeadRow key={lead.company.id} lead={lead} />
                ))}
              </ul>
            )}
          </Section>

          <Section
            title="People to contact"
            count={data.contacts.length}
            empty="Everyone at your saved companies has heard from you."
          >
            {data.contacts.length > 0 && (
              <ul className="grid gap-3">
                {data.contacts.map((c) => (
                  <ContactItem key={c.opportunityId} item={c} />
                ))}
              </ul>
            )}
          </Section>

          <Section title="Follow-ups due" count={data.followUps.length} empty="No follow-ups due.">
            {data.followUps.length > 0 && (
              <ul className="grid gap-3">
                {data.followUps.map((f) => (
                  <FollowUpItem key={f.outreachId ?? f.opportunityId} item={f} />
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  more,
  children,
}: {
  title: string;
  count: number;
  empty: string;
  more?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">
          {title} <span className="text-sm font-normal text-muted-foreground">{count}</span>
        </h2>
        {more}
      </div>
      {count === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : children}
    </section>
  );
}

const card = "grid gap-3 rounded-[12px] border border-border bg-card p-4 shadow-card sm:grid-cols-[minmax(0,1fr)_auto]";

function ContactItem({ item }: { item: TodayContact }) {
  const log = useLogOutreach();
  const why = signalPhrase(item.signal);

  return (
    <li className={card}>
      <div className="grid gap-1 text-sm">
        <p>
          <Link href={`/companies/${item.company.id}`} className="font-medium hover:underline">
            {item.company.name}
          </Link>
          {item.roleTitle && <span className="text-muted-foreground"> · {item.roleTitle}</span>}
        </p>
        {why && <p className="text-muted-foreground">Why now: {why}</p>}
        {item.contact ? (
          <p>
            Write to <span className="font-medium">{item.contact.name}</span>
            {item.contact.title && `, ${item.contact.title}`}
            {item.contact.email && <span className="text-muted-foreground"> · {item.contact.email}</span>}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Find someone:</span>
            {item.lookFor.slice(0, 3).map((t) => (
              <a
                key={t}
                href={linkedinPeopleSearch(item.company.name, t)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted"
              >
                {t}
                <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden />
              </a>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:justify-end">
        <Button size="sm" render={<Link href={`/companies/${item.company.id}#outreach`} />}>
          Write note
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={log.isPending}
          onClick={() =>
            log.mutate(
              { companyId: item.company.id, contactId: item.contact?.id ?? null, channel: "email" },
              {
                onSuccess: () => toast.success(`Logged. Follow-up with ${item.company.name} set for a week out.`),
                onError: (err) => toast.error(err.message),
              },
            )
          }
        >
          I sent it
        </Button>
      </div>
    </li>
  );
}

function FollowUpItem({ item }: { item: TodayFollowUp }) {
  const log = useLogOutreach();
  const updateOutreach = useUpdateOutreach();
  const updateOpp = useUpdateOpportunity();
  const busy = log.isPending || updateOutreach.isPending || updateOpp.isPending;
  const onError = (err: Error) => toast.error(err.message);

  async function followedUp() {
    try {
      if (item.outreachId) await updateOutreach.mutateAsync({ id: item.outreachId, nextFollowUpAt: null });
      await log.mutateAsync({
        companyId: item.company.id,
        contactId: item.contact?.id ?? null,
        channel: "email",
        note: "Follow-up",
      });
      toast.success(`Logged. Next check-in with ${item.company.name} in a week.`);
    } catch (err) {
      onError(err as Error);
    }
  }

  function gotReply() {
    if (item.outreachId) {
      updateOutreach.mutate({ id: item.outreachId, responded: true }, { onError });
    } else {
      updateOpp.mutate({ id: item.opportunityId, status: "response", followUpDays: null }, { onError });
    }
  }

  function snooze() {
    if (item.outreachId) {
      const at = new Date(Date.now() + SNOOZE_DAYS * 86_400_000).toISOString();
      updateOutreach.mutate({ id: item.outreachId, nextFollowUpAt: at }, { onError });
    } else {
      updateOpp.mutate({ id: item.opportunityId, followUpDays: SNOOZE_DAYS }, { onError });
    }
  }

  const due = relativeDay(item.dueAt);
  return (
    <li className={card}>
      <div className="grid gap-1 text-sm">
        <p>
          <Link href={`/companies/${item.company.id}`} className="font-medium hover:underline">
            {item.company.name}
          </Link>
          {item.roleTitle && <span className="text-muted-foreground"> · {item.roleTitle}</span>}
        </p>
        <p className="text-muted-foreground">
          {item.outreachId
            ? `You wrote to ${item.contact?.name ?? "them"}${item.lastSentAt ? ` ${relativeDay(item.lastSentAt)}` : ""} with no reply yet.`
            : "You applied and haven't written to anyone yet."}{" "}
          Due {due}.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2 sm:justify-end">
        {item.outreachId ? (
          <Button size="sm" disabled={busy} onClick={followedUp}>
            I followed up
          </Button>
        ) : (
          <Button size="sm" render={<Link href={`/companies/${item.company.id}#outreach`} />}>
            Write note
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={gotReply}>
          Got a reply
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={snooze}>
          Snooze {SNOOZE_DAYS} days
        </Button>
      </div>
    </li>
  );
}
