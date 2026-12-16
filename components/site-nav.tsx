"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openFeedback } from "@/components/feedback-button";
import { useSession, useSignOut } from "@/lib/api";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/today", label: "Today" },
  { href: "/outreach", label: "Outreach" },
  { href: "/templates", label: "Templates" },
  { href: "/settings/profile", label: "Search profile" },
];

export function SiteNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const signOut = useSignOut();
  return (
    <header className="border-b border-border bg-white/55 backdrop-blur-md">
      {session && !session.isOwner && (
        <div className="truncate border-b border-demo-border bg-demo-bg px-4 py-1.5 text-center text-[13px] text-demo-fg">
          <strong>Early build, sample data.</strong> Poke around and{" "}
          <button type="button" onClick={openFeedback} className="font-medium underline underline-offset-4">
            tell me what you think
          </button>
          .
        </div>
      )}
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 pt-3 pb-2 sm:flex-nowrap sm:pb-3">
        <Link
          href={session?.isOwner ? "/today" : "/"}
          className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight"
        >
          ScoutReach
        </Link>
        {/* On phones the links get their own row and scroll sideways if they ever run out of room. */}
        <div className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-5 overflow-x-auto px-4 pb-1 whitespace-nowrap sm:order-none sm:mx-0 sm:w-auto sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "shrink-0 border-b-2 border-transparent pb-0.5 text-sm text-muted-foreground hover:text-foreground",
                pathname.startsWith(link.href) && "border-primary font-medium text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
        </div>
        {/* Only shown when a password is configured (i.e. on the hosted site). */}
        {session?.signInAvailable && (
          <span className="ml-auto shrink-0 text-sm">
            {session.isOwner ? (
              <button
                type="button"
                onClick={() => signOut.mutate()}
                className="text-muted-foreground hover:text-foreground"
              >
                Sign out
              </button>
            ) : (
              <Link href="/login" className="text-muted-foreground hover:text-foreground">
                Owner sign in
              </Link>
            )}
          </span>
        )}
      </nav>
    </header>
  );
}

