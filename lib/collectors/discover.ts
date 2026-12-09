import { looksLikeFundName } from "@/lib/formd/filters";
import type { Db } from "@/lib/db";
import type { SearchProfile } from "@/lib/search-profile";
import { checkCompanyBoard } from "./boards";
import { mapLimit } from "./fetch";
import { collectHn } from "./hn";
import { collectNews } from "./news";

// Finding new companies without a search engine:
//   1. Hacker News "Who is hiring?" posts that fit the profile
//   2. funding and leadership news headlines
//   3. a job board lookup for every new company (Form D, HN, news), checked
//      against the company's own site
// Reading the boards of companies already being watched is in run.ts.

const LOOKUP_CONCURRENCY = 3;
// Companies first seen this long ago that never got a board lookup are skipped.
const LOOKUP_WINDOW_DAYS = 60;

export type DiscoverResult = {
  hn: { posts: number; kept: number } | { error: string };
  news: { funding: number; leadership: number; errors: string[] } | { error: string };
  lookups: { checked: number; found: number; newRoles: number; errors: string[]; remaining: number };
};

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Looks for a job board at new companies that haven't been checked yet, newest first. */
export async function lookUpNewBoards(db: Db, profile: SearchProfile, deadline: number) {
  const companies = await db.company.findMany({
    where: {
      boardCheckedAt: null,
      firstSeenAt: { gt: new Date(Date.now() - LOOKUP_WINDOW_DAYS * 86_400_000) },
      OR: [{ opportunity: null }, { opportunity: { skippedReason: null } }],
    },
    orderBy: { firstSeenAt: "desc" },
    select: { id: true, name: true, opportunity: { select: { id: true } } },
    take: 200,
  });
  // Funds and banks that file Form Ds don't have job boards worth finding.
  const queue = companies.filter((c) => c.opportunity || !looksLikeFundName(c.name));
  const result = { checked: 0, found: 0, newRoles: 0, errors: [] as string[], remaining: 0 };
  await mapLimit(queue, LOOKUP_CONCURRENCY, async (c) => {
    if (Date.now() > deadline) return;
    try {
      const check = await checkCompanyBoard(db, c.id, profile);
      result.checked++;
      if (check) {
        result.found++;
        result.newRoles += check.newSignals;
      }
    } catch (err) {
      result.checked++;
      result.errors.push(`${c.name}: ${message(err)}`);
    }
  });
  result.remaining = queue.length - result.checked;
  return result;
}

export async function discover(db: Db, profile: SearchProfile, deadline: number): Promise<DiscoverResult> {
  const [hn, news] = await Promise.all([
    collectHn(db, profile).catch((err) => ({ error: message(err) })),
    collectNews(db, profile).catch((err) => ({ error: message(err) })),
  ]);
  const lookups = await lookUpNewBoards(db, profile, deadline);
  await db.appState.upsert({
    where: { id: 1 },
    update: { lastDiscoverAt: new Date() },
    create: { id: 1, lastDiscoverAt: new Date() },
  });
  return {
    hn: "error" in hn ? hn : { posts: hn.posts, kept: hn.kept },
    news,
    lookups,
  };
}
