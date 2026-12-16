"use client";

import { CheckIcon, CopyIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { copyText } from "@/components/copy";
import { formatDate } from "@/components/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDeleteFeedback, useFeedback, useMarkFeedback, useSession } from "@/lib/api";
import { FEEDBACK_KINDS, feedbackAsText, type FeedbackItem } from "@/lib/feedback";
import { cn } from "@/lib/utils";

/**
 * The owner's feedback notes. Open notes come first; "Copy open notes" gives
 * them as plain text to paste into a chat with Claude.
 */
export default function FeedbackPage() {
  const { data: session } = useSession();
  const allowed = session?.feedbackAllowed ?? false;
  const { data: items, isLoading, error } = useFeedback(allowed);
  const [showDone, setShowDone] = useState(false);

  if (session && !allowed) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-semibold">Feedback</h1>
        <p className="mt-2 text-muted-foreground">Feedback notes are only for the site&apos;s owner.</p>
      </div>
    );
  }

  const open = items?.filter((item) => !item.doneAt) ?? [];
  const done = items?.filter((item) => item.doneAt) ?? [];

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Feedback</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Notes you left with the Feedback button. Only you can see them.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={open.length === 0}
          onClick={() => copyText(feedbackAsText(items ?? []), `${open.length} open notes copied`)}
        >
          <CopyIcon aria-hidden />
          Copy open notes
        </Button>
      </div>

      {isLoading || !session ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">{error.message}</p>
      ) : open.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No open notes. Use the Feedback button at the bottom right of any page to leave one.
        </p>
      ) : (
        <ul className="grid gap-3">
          {open.map((item) => (
            <FeedbackRow key={item.id} item={item} />
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => setShowDone(!showDone)}
            className="justify-self-start text-sm text-muted-foreground hover:text-foreground"
          >
            {showDone ? "Hide" : "Show"} {done.length} done
          </button>
          {showDone && (
            <ul className="grid gap-3">
              {done.map((item) => (
                <FeedbackRow key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function FeedbackRow({ item }: { item: FeedbackItem }) {
  const mark = useMarkFeedback();
  const remove = useDeleteFeedback();
  const isDone = Boolean(item.doneAt);
  const path = item.page.split("?")[0];
  return (
    <li className={cn("rounded-lg border bg-card p-4", isDone && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">{FEEDBACK_KINDS[item.kind]}</Badge>
        <Link href={item.page} className="font-mono hover:text-foreground">
          {path}
        </Link>
        <span>· {formatDate(item.createdAt)}</span>
      </div>
      <p className="mt-2 text-sm whitespace-pre-wrap">{item.note}</p>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={mark.isPending}
          onClick={() => mark.mutate({ id: item.id, done: !isDone })}
        >
          {isDone ? <RotateCcwIcon aria-hidden /> : <CheckIcon aria-hidden />}
          {isDone ? "Reopen" : "Done"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm("Delete this note?")) remove.mutate(item.id);
          }}
        >
          <Trash2Icon aria-hidden />
          Delete
        </Button>
      </div>
    </li>
  );
}
