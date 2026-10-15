"use client";

import { toast } from "sonner";
import { formatDate, relativeDay } from "@/components/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useUpdateOutreach } from "@/lib/api";
import type { OutreachItem } from "@/lib/types";

export function OutreachHistory({ outreach }: { outreach: OutreachItem[] }) {
  const update = useUpdateOutreach();
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Outreach history</CardTitle>
      </CardHeader>
      <CardContent>
        {outreach.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing sent yet.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {outreach.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                <div>
                  <span className="font-medium">{formatDate(r.sentAt, { year: true })}</span>
                  <span className="text-muted-foreground">
                    {" "}· {r.channel}
                    {r.contact && ` to ${r.contact.name}`}
                    {r.template && ` · ${r.template.name}`}
                  </span>
                  <div className="text-xs text-muted-foreground">
                    {r.responseAt
                      ? `Replied ${formatDate(r.responseAt)}`
                      : r.nextFollowUpAt
                        ? `Follow up ${relativeDay(r.nextFollowUpAt)} (${formatDate(r.nextFollowUpAt)})`
                        : "No follow-up set"}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={update.isPending}
                  onClick={() =>
                    update.mutate(
                      { id: r.id, responded: !r.responseAt },
                      { onError: (err) => toast.error(err.message) },
                    )
                  }
                >
                  {r.responseAt ? "Undo reply" : "Got a reply"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
