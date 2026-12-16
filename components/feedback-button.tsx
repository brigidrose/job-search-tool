"use client";

import { MessageSquarePlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSendFeedback, useSession, type FeedbackInput } from "@/lib/api";
import { cn } from "@/lib/utils";

const KINDS: { value: FeedbackInput["kind"]; label: string; hint: string }[] = [
  { value: "bug", label: "Bug", hint: "Something is broken or wrong" },
  { value: "feature", label: "Feature", hint: "Something it should do, or do differently" },
  { value: "design", label: "Design", hint: "How something looks or reads" },
];

/** Fired by other parts of the page (the demo banner) to open the Feedback box. */
export const OPEN_FEEDBACK_EVENT = "scoutreach:open-feedback";

export function openFeedback() {
  window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT));
}

/**
 * A Feedback button on every page, for anyone. The note, its type and the
 * page it was sent from are saved to the owner's database and listed on the
 * Feedback page, which only the owner can read.
 */
export function FeedbackButton() {
  const { data: session } = useSession();
  const send = useSendFeedback();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackInput["kind"]>("bug");
  const [note, setNote] = useState("");
  const [page, setPage] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Owner (or a preview): can read the notes. Everyone else is a visitor.
  const canRead = session?.feedbackAllowed ?? false;

  useEffect(() => {
    function show() {
      setPage(window.location.pathname + window.location.search);
      setError(null);
      setOpen(true);
    }
    window.addEventListener(OPEN_FEEDBACK_EVENT, show);
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, show);
  }, []);

  if (!session) return null;

  async function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (!note.trim() || send.isPending) return;
    setError(null);
    try {
      await send.mutateAsync({
        kind,
        note: note.trim(),
        page,
        screen: `${window.innerWidth}×${window.innerHeight}`,
      });
      setOpen(false);
      setNote("");
      if (canRead) {
        toast.success("Feedback saved", {
          action: { label: "See notes", onClick: () => router.push("/feedback") },
        });
      } else {
        toast.success("Thanks! Your note went straight to Brigid.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save it. Your note is still here.");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Read the page when the box opens, so the note is tied to where you were.
        if (next) setPage(window.location.pathname + window.location.search);
        setError(null);
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="fixed right-4 bottom-4 z-40 rounded-full bg-card shadow-md print:hidden"
          />
        }
      >
        <MessageSquarePlusIcon aria-hidden />
        Feedback
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{canRead ? "Send feedback" : "Tell me what you think"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">What kind?</span>
            <div role="radiogroup" aria-label="Kind of feedback" className="grid grid-cols-3 gap-2">
              {KINDS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={kind === option.value}
                  title={option.hint}
                  onClick={() => setKind(option.value)}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm transition-colors",
                    kind === option.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border hover:bg-muted",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {KINDS.find((option) => option.value === kind)?.hint}
            </p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="feedback-note">{canRead ? "What should change?" : "What's on your mind?"}</Label>
            <Textarea
              id="feedback-note"
              autoFocus
              required
              rows={5}
              maxLength={canRead ? 5000 : 2000}
              placeholder="What you saw, and what you expected instead"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
            />
          </div>
          {canRead ? (
            <p className="text-xs text-muted-foreground">
              Saved with the page you&apos;re on, <code className="font-mono">{page || "/"}</code>. Only
              you can see it, on{" "}
              <Link href="/feedback" onClick={() => setOpen(false)} className="underline underline-offset-4">
                your feedback notes
              </Link>
              .
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Goes privately to Brigid, with the page you&apos;re on. No name or email needed.
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={!note.trim() || send.isPending}>
              {send.isPending ? "Sending…" : canRead ? "Save" : "Send"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
