"use client";

import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSearchProfile } from "@/lib/api";
import type { ContactItem, LeadRow } from "@/lib/types";
import { linkedinPeopleSearch, whoToContact } from "@/lib/titles";

/**
 * Who usually hires for the best role here, from the profile's "who hires"
 * list, each with a LinkedIn people search the user opens themselves.
 * People already on file with one of those titles are named first.
 */
export function WhoToContact({ lead, contacts }: { lead: LeadRow; contacts: ContactItem[] }) {
  const { data: profile } = useSearchProfile();
  if (!profile) return null;

  const role = lead.bestRole?.title ?? null;
  const { function: fn, titles } = whoToContact(role, profile);
  const lower = (s: string) => s.toLowerCase();
  const onFile = contacts.filter((c) => c.title && titles.some((t) => lower(c.title!).includes(lower(t))));

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Who to contact</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p className="text-muted-foreground">
          {role ? `For ${role}, ` : fn ? `For ${fn.toLowerCase()} roles, ` : ""}
          look for the person who would manage you. At a small company that&apos;s often a founder.
        </p>
        {onFile.length > 0 && (
          <p>
            Already on file:{" "}
            {onFile.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                <span className="font-medium">{c.name}</span> ({c.title})
              </span>
            ))}
          </p>
        )}
        <ul className="flex flex-wrap gap-1.5">
          {titles.map((t) => (
            <li key={t}>
              <a
                href={linkedinPeopleSearch(lead.company.name, t)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted"
              >
                {t}
                <ExternalLinkIcon className="size-3 text-muted-foreground" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Each opens a LinkedIn people search. Add who you find under Contacts.{" "}
          <Link href="/settings/profile" className="underline underline-offset-4">
            Change these titles
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
