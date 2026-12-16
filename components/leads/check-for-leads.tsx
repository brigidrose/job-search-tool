"use client";

import { InfoIcon, RefreshCwIcon } from "lucide-react";
import { Popover } from "@base-ui/react/popover";
import { useState } from "react";
import { toast } from "sonner";
import { formatDate, timeAgo } from "@/components/format";
import { useDiscover, useSession, type DiscoverSummary } from "@/lib/api";

// The daily run (vercel.json) is at 13:00 UTC.
const DAILY_RUN = "around 8 AM Eastern";
const STALE_MS = 30 * 60 * 60_000;

export function discoverToast(r: DiscoverSummary) {
  const d = r.discovery;
  const parts = [
    "kept" in d.hn ? `${d.hn.kept} from Hacker News` : null,
    "funding" in d.news ? `${d.news.funding + d.news.leadership} from the news` : null,
    `${d.lookups.found} new job boards found`,
    `${d.lookups.newRoles + r.boards.newSignals} new matching roles`,
  ].filter(Boolean);
  return parts.join(", ");
}

/**
 * When ScoutReach last looked for leads, a button to look now, and why
 * looking is a button at all.
 */
export function CheckForLeads({ lastDiscoverAt }: { lastDiscoverAt: string | null }) {
  const { data: session } = useSession();
  const discover = useDiscover();
  const isOwner = !!session?.isOwner;
  const [now] = useState(() => Date.now());
  const stale = !lastDiscoverAt || now - new Date(lastDiscoverAt).getTime() > STALE_MS;

  function run() {
    const id = toast.loading("Checking job boards, Hacker News and funding news…");
    discover.mutate(undefined, {
      onSuccess: (r) => toast.success(discoverToast(r), { id }),
      onError: (err) => toast.error(err.message, { id }),
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
      <span>
        {discover.isPending
          ? "Checking for new leads. This can take up to 4 minutes."
          : lastDiscoverAt
            ? `Checked for new leads ${timeAgo(lastDiscoverAt)}.`
            : "ScoutReach hasn't checked job boards for new leads yet."}
        {isOwner && stale && lastDiscoverAt && !discover.isPending && (
          <span className="text-destructive"> The daily check hasn&apos;t run since {formatDate(lastDiscoverAt)}.</span>
        )}
      </span>
      <button
        type="button"
        className="inline-flex items-center gap-1 font-medium text-primary hover:text-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
        disabled={discover.isPending || !isOwner}
        title={isOwner ? undefined : "In the demo, only the site's owner can run a check"}
        onClick={run}
      >
        <RefreshCwIcon className={discover.isPending ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden />
        {discover.isPending ? "Checking…" : "Check now"}
      </button>
      <span aria-hidden>·</span>
      <Popover.Root>
        <Popover.Trigger
          openOnHover
          delay={100}
          className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
        >
          Where leads come from
          <InfoIcon className="size-3.5" aria-hidden />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="start">
            <Popover.Popup className="max-w-xs rounded-[10px] border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-md">
              Once a day, {DAILY_RUN}, ScoutReach reads company job boards, Hacker News hiring posts, funding
              news and SEC filings, then ranks each company against your search profile. Reading every job
              board takes a few minutes, so it can&apos;t happen each time you open the page.{" "}
              <span className="font-medium">Check now</span> runs it without waiting for tomorrow; each press
              covers a batch of companies.
              {!isOwner && " In the demo, only the site's owner can run a check."}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
