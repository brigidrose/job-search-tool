"use client";

import { EyeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWatch } from "@/lib/api";
import { useControlledOpen, type ControlledOpen } from "@/lib/use-controlled-open";

/** Adds a company to watch by careers page, job board link, or name. */
export function WatchDialog(control: ControlledOpen = {}) {
  const router = useRouter();
  const { open, setOpen, showTrigger } = useControlledOpen(control);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const watch = useWatch();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const r = await watch.mutateAsync(input);
      toast.success(
        r.board
          ? `Watching ${r.name}: ${r.board.openRoles} open roles, ${r.board.newSignals} that fit you`
          : `Watching ${r.name}. No job board found yet; add one on its page.`,
      );
      setOpen(false);
      setInput("");
      router.push(`/companies/${r.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger && (
        <DialogTrigger render={<Button variant="outline" />}>
          <EyeIcon aria-hidden />
          Watch a company
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Watch a company</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="watch-input">Careers page, job board link, or company name</Label>
            <Input
              id="watch-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="https://acme.com/careers or Acme"
              required
              autoFocus
            />
          </div>
          <p className="text-xs text-muted-foreground">
            ScoutReach finds the company&apos;s job board (Greenhouse, Lever, Ashby, Workable, or
            SmartRecruiters), reads it every day, and shows roles that fit your profile. A careers page
            link is the surest way in; a name alone is matched by guessing.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="submit" disabled={watch.isPending}>
              {watch.isPending ? "Looking for the board…" : "Watch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
