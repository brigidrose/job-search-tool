"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, useSignOut } from "@/lib/api";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/today", label: "Today" },
  { href: "/outreach", label: "Outreach" },
  { href: "/templates", label: "Templates" },
  { href: "/settings/profile", label: "Search profile" },
  { href: "/about", label: "About" },
];

export function SiteNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const signOut = useSignOut();
  return (
    <header className="border-b border-border bg-white/55 backdrop-blur-md">
      {session && !session.isOwner && (
        <div className="border border-demo-border bg-demo-bg px-4 py-2 text-center text-[13px] text-demo-fg">
          <strong>Demo.</strong> Companies with .example addresses are samples; the rest are real
          companies ScoutReach found in SEC filings, Hacker News and funding news. Try anything:
          changes reset every {session.demoResetMinutes} minutes.{" "}
          <Link href="/about" className="font-medium underline underline-offset-4">
            How it works
          </Link>
        </div>
      )}
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/today" className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
          ScoutReach
        </Link>
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "border-b-2 border-transparent pb-0.5 text-sm text-muted-foreground hover:text-foreground",
              pathname.startsWith(link.href) && "border-primary font-medium text-foreground",
            )}
          >
            {link.label}
          </Link>
        ))}
        {/* Only shown when a password is configured (i.e. on the hosted site). */}
        {session?.signInAvailable && (
          <span className="ml-auto text-sm">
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
