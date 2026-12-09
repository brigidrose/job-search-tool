import { ExternalLinkIcon } from "lucide-react";
import { formatCalendarDate, formatDate, formatMoney } from "@/components/format";
import { SIGNAL_LABELS, type SignalItem } from "@/lib/types";
import { cn } from "@/lib/utils";

// Every signal shows where it came from, when its source published it, and
// when ScoutReach found it, so stale signals never look current.
export function SignalList({ signals, limit }: { signals: SignalItem[]; limit?: number }) {
  const shown = limit ? signals.slice(0, limit) : signals;
  return (
    <ul className="grid gap-1.5 text-sm">
      {shown.map((s) => (
        <li key={s.id} className={cn("flex flex-wrap items-baseline gap-x-2", s.closedAt && "text-muted-foreground")}>
          <span className="text-xs font-medium text-muted-foreground">{SIGNAL_LABELS[s.type]}</span>
          <a
            href={s.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            {s.title}
            <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden />
          </a>
          {s.type === "formd" && s.details?.dateOfFirstSale && (
            <span className="text-xs text-muted-foreground">
              first sale {formatCalendarDate(s.details.dateOfFirstSale)}
              {s.details.totalAmountSold !== undefined &&
                ` · ${formatMoney(s.details.totalAmountSold)} sold`}
            </span>
          )}
          {s.closedAt && (
            <span className="rounded-full border px-1.5 text-xs">closed {formatDate(s.closedAt)}</span>
          )}
          {(s.type === "funding" || s.type === "leadership") && s.details?.source && (
            <span className="text-xs text-muted-foreground">{s.details.source}</span>
          )}
          {s.type === "hn_hiring" && s.details?.summary && (
            <span className="basis-full text-xs text-muted-foreground line-clamp-2">{s.details.summary}</span>
          )}
          {(s.type === "board_posting" || s.type === "hn_hiring") && s.details?.location && (
            <span className="text-xs text-muted-foreground">
              {s.details.location}
              {s.details.remote && " · remote"}
              {s.details.salary && ` · ${s.details.salary}`}
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            · {s.type === "formd" ? "filed" : s.type === "hn_hiring" ? "posted" : "published"}{" "}
            {s.sourceDate
              ? s.type === "formd"
                ? formatCalendarDate(s.sourceDate)
                : formatDate(s.sourceDate)
              : "date unknown"}{" "}
            · found {formatDate(s.foundAt)}
          </span>
        </li>
      ))}
      {limit && signals.length > limit && (
        <li className="text-xs text-muted-foreground">+{signals.length - limit} more on the company page</li>
      )}
    </ul>
  );
}
