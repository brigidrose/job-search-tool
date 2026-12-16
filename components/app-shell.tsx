"use client";

import { usePathname } from "next/navigation";
import { FeedbackButton } from "@/components/feedback-button";
import { SiteNav } from "@/components/site-nav";

/**
 * The app's nav and page frame. The landing page at "/" draws its own
 * full-width layout, so it gets neither.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") {
    return (
      <>
        {children}
        <FeedbackButton />
      </>
    );
  }
  return (
    <>
      <SiteNav />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <FeedbackButton />
    </>
  );
}
