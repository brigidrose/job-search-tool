"use client";

import Link from "next/link";
import { toast } from "sonner";
import { AppliedDialog } from "@/components/applied-dialog";
import { formatDate, relativeDay } from "@/components/format";
import { CheckForLeads } from "@/components/leads/check-for-leads";
import { LeadRow } from "@/components/leads/lead-row";
import { Button } from "@/components/ui/button";
import { useLogOutreach, useToday, useUpdateOpportunity, useUpdateOutreach, type TodayData } from "@/lib/api";
import type { TodayActivity, TodayReminder } from "@/lib/leads";
import { cn } from "@/lib/utils";

const REMIND_AGAIN_DAYS = 3;

/**
 * The daily page: the best new leads, then "This week": reminders that ask
 * for a next step, and what happened in the last seven days. "This week"
 * always shows something, starting with the week's numbers.
 */
export default function TodayPage() {
  const { data, isPending, error } = useToday();

  return (
    <div className="grid gap-8 *:min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">Today</h1>
          <p className="text-sm text-muted-foreground">
            {data ? `New leads since ${formatDate(data.since)}, and your week so far.` : "New leads and your week so far."}
          </p>
        </div>
        <AppliedDialog />
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">Couldn&apos;t load Today: {error.message}</p>
      ) : (
        <>
          <section className="grid gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">
                Best new leads <span className="text-sm font-normal text-muted-foreground">{data.newLeads.length}</span>
              </h2>
              {data.moreNewLeads > 0 && (
                <Link href="/leads" className="text-sm underline underline-offset-4">
                  {data.moreNewLeads} more on Leads
                </Link>
              )}
            </div>
            <CheckForLeads lastDiscoverAt={data.lastDiscoverAt} />
            {data.newLeads.length > 0 ? (
              <ul className="rounded-[12px] border border-border bg-card px-3 shadow-card">
                {data.newLeads.map((lead) => (
                  <LeadRow key={lead.company.id} lead={lead} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No new leads since your last visit.{" "}
                <Link href="/leads" className="underline underline-offset-4">
                  Browse all leads
                </Link>
              </p>
            )}
          </section>

          <ThisWeek data={data} />
        </>
      )}
    </div>
  );
}

function ThisWeek({ data }: { data: TodayData }) {
  const w = data.week;
  const stats = [
    { n: w.saved, label: "saved" },
    { n: w.applied, label: "applied" },
    { n: w.messages, label: w.messages === 1 ? "message sent" : "messages sent" },
    { n: w.replies, label: w.replies === 1 ? "reply" : "replies" },
  ];
  const quiet = data.reminders.length === 0 && data.activity.length === 0;

  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">This week</h2>
        <p className="text-sm text-muted-foreground">Reminders and what happened in the last 7 days.</p>
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-[12px] border border-border bg-card px-4 py-3 shadow-card">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{s.n}</dd>
          </div>
        ))}
      </dl>

      {data.reminders.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">Reminders</h3>
          <ul className="grid gap-2">
            {data.reminders.map((r) => (
              <ReminderItem key={r.outreachId ?? r.opportunityId} item={r} />
            ))}
          </ul>
          {data.moreReminders > 0 && (
            <Link href="/outreach" className="text-sm underline underline-offset-4">
              {data.moreReminders} more on Outreach
            </Link>
          )}
        </div>
      )}

      {data.activity.length > 0 && (
        <div className="grid gap-2">
          <h3 className="text-sm font-medium">Activity</h3>
          <ul className="rounded-[12px] border border-border bg-card px-4 shadow-card">
            {data.activity.map((a) => (
              <ActivityItem key={a.key} item={a} />
            ))}
          </ul>
          {data.moreActivity > 0 && (
            <p className="text-xs text-muted-foreground">And {data.moreActivity} more earlier this week.</p>
          )}
        </div>
      )}

      {quiet && (
        <p className="rounded-[12px] border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing to remind you about yet. Save a lead above, or press <span className="font-medium">I just applied</span>{" "}
          after you apply somewhere, and your week fills in here.
        </p>
      )}
    </section>
  );
}

const KIND_DOT: Record<TodayActivity["kind"], string> = {
  saved: "bg-muted-foreground",
  applied: "bg-primary",
  message: "bg-primary",
  reply: "bg-green-600",
  status: "bg-muted-foreground",
  roles: "bg-amber-500",
  news: "bg-amber-500",
};

function ActivityItem({ item }: { item: TodayActivity }) {
  return (
    <li className="flex items-baseline gap-3 border-b border-border py-2.5 text-sm last:border-b-0">
      <span className={cn("size-2 shrink-0 translate-y-[-1px] rounded-full", KIND_DOT[item.kind])} aria-hidden />
      <Link href={`/companies/${item.company.id}`} className="min-w-0 flex-1 hover:underline">
        {item.text}
      </Link>
      <span className="shrink-0 text-xs text-muted-foreground">{relativeDay(item.at)}</span>
    </li>
  );
}

function reminderText(item: TodayReminder) {
  const when = item.since ? relativeDay(item.since) : null;
  switch (item.kind) {
    case "message":
      return `You wrote to ${item.contact?.name ?? "someone"} at ${item.company.name}${when ? ` ${when}` : ""} and haven't heard back. Follow up?`;
    case "applied":
      return `You applied${item.roleTitle ? ` for ${item.roleTitle}` : ""} at ${item.company.name}${when ? ` ${when}` : ""}. Message someone there?`;
    case "saved":
      return `You saved ${item.company.name}${when ? ` ${when}` : ""} and haven't written to anyone yet. Reach out?`;
  }
}

function ReminderItem({ item }: { item: TodayReminder }) {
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
    if (item.outreachId) updateOutreach.mutate({ id: item.outreachId, responded: true }, { onError });
  }

  function later() {
    const done = () => toast.success(`I'll remind you about ${item.company.name} in ${REMIND_AGAIN_DAYS} days.`);
    if (item.outreachId) {
      const at = new Date(Date.now() + REMIND_AGAIN_DAYS * 86_400_000).toISOString();
      updateOutreach.mutate({ id: item.outreachId, nextFollowUpAt: at }, { onSuccess: done, onError });
    } else {
      updateOpp.mutate({ id: item.opportunityId, followUpDays: REMIND_AGAIN_DAYS }, { onSuccess: done, onError });
    }
  }

  return (
    <li className="grid gap-3 rounded-[12px] border border-border bg-card p-4 text-sm shadow-card sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <p>
        <Link href={`/companies/${item.company.id}`} className="hover:underline">
          {reminderText(item)}
        </Link>
      </p>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {item.kind === "message" ? (
          <>
            <Button size="sm" disabled={busy} onClick={followedUp}>
              I followed up
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={gotReply}>
              Got a reply
            </Button>
          </>
        ) : (
          <Button size="sm" nativeButton={false} render={<Link href={`/companies/${item.company.id}#outreach`} />}>
            Write a note
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={later}>
          Later
        </Button>
      </div>
    </li>
  );
}
