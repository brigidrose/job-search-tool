import type { BoardProvider } from "@/app/generated/prisma/client";
import { linkFormDLead } from "@/lib/companies";
import { ownerDb, type Db } from "@/lib/db";
import { scanFormD } from "@/lib/formd/scan";
import { getSearchProfile } from "@/lib/search-profile-server";
import { BoardError, checkCompanyBoard, PROVIDER_KEYS, PROVIDERS } from "./boards";
import { discover, type DiscoverResult } from "./discover";

// Runs every collector and records one CollectorRun row per source, so a
// failing source is visible in the app. Collectors only ever write to the
// owner's data; the demo copies what it needs from there.

export const SOURCES = [
  { key: "formd", label: "SEC Form D" },
  { key: "hn", label: "Hacker News Who's hiring" },
  { key: "news", label: "Funding and leadership news" },
  { key: "lookup", label: "Board lookups for new companies" },
  ...PROVIDER_KEYS.map((key) => ({ key, label: PROVIDERS[key].label })),
] as const;

// A source is flagged after this many failed runs in a row.
const FLAG_AFTER = 3;
const BOARD_CONCURRENCY = 4;

type SourceTally = { items: number; errors: string[] };

async function record(db: Db, source: string, startedAt: Date, tally: SourceTally) {
  await db.collectorRun.create({
    data: {
      source,
      startedAt,
      finishedAt: new Date(),
      ok: tally.errors.length === 0,
      items: tally.items,
      error: tally.errors.length ? tally.errors.slice(0, 5).join("; ").slice(0, 1000) : null,
    },
  });
}

export type CollectResult = {
  formd: { leadsAdded: number; errors: string[] } | { skipped: string };
  discovery: DiscoverResult;
  boards: { companiesChecked: number; newSignals: number; errors: number; unfinished: number };
};

/**
 * Daily read of every watched board: companies with a known board that
 * haven't been skipped, plus saved companies (whose board may still be
 * unknown). Oldest check first, until `deadline`; the rest go first next run.
 */
export async function checkWatchedBoards(db: Db, deadline: number) {
  const profile = await getSearchProfile(db);
  const dayAgo = new Date(Date.now() - 20 * 3_600_000);
  const companies = await db.company.findMany({
    where: {
      OR: [
        { boardProvider: { not: null }, OR: [{ opportunity: null }, { opportunity: { skippedReason: null } }] },
        { opportunity: { savedAt: { not: null }, skippedReason: null } },
      ],
      // Already read today (e.g. by "Find more"): skip.
      AND: [{ OR: [{ boardCheckedAt: null }, { boardCheckedAt: { lt: dayAgo } }] }],
    },
    orderBy: { boardCheckedAt: { sort: "asc", nulls: "first" } },
    select: { id: true, name: true, boardProvider: true },
  });

  const startedAt = new Date();
  const tallies = Object.fromEntries(
    PROVIDER_KEYS.map((k) => [k, { items: 0, errors: [] as string[] }]),
  ) as Record<BoardProvider, SourceTally>;
  let checked = 0;
  let newSignals = 0;
  let next = 0;

  await Promise.all(
    Array.from({ length: BOARD_CONCURRENCY }, async () => {
      while (next < companies.length && Date.now() < deadline) {
        const company = companies[next++];
        try {
          const result = await checkCompanyBoard(db, company.id, profile);
          checked++;
          if (result) {
            tallies[result.provider].items += result.newSignals;
            newSignals += result.newSignals;
          }
        } catch (err) {
          checked++;
          // Attribute the failure to the company's known provider when there is one.
          const provider = company.boardProvider ?? "greenhouse";
          const message = err instanceof BoardError || err instanceof Error ? err.message : String(err);
          tallies[provider].errors.push(`${company.name}: ${message}`);
        }
      }
    }),
  );

  for (const provider of PROVIDER_KEYS) await record(db, provider, startedAt, tallies[provider]);
  const errors = PROVIDER_KEYS.reduce((n, k) => n + tallies[k].errors.length, 0);
  return { companiesChecked: checked, newSignals, errors, unfinished: companies.length - checked };
}

/** Finds new companies (HN, news, board lookups) and logs each source's run. */
export async function runDiscovery(db: Db, deadline: number) {
  const profile = await getSearchProfile(db);
  const startedAt = new Date();
  const result = await discover(db, profile, deadline);
  const tally = (r: { error: string } | object, items: number, errors: string[] = []) => ({
    items,
    errors: "error" in r ? [r.error] : errors,
  });
  await record(db, "hn", startedAt, tally(result.hn, "kept" in result.hn ? result.hn.kept : 0));
  await record(
    db,
    "news",
    startedAt,
    tally(result.news, "funding" in result.news ? result.news.funding + result.news.leadership : 0, "errors" in result.news ? result.news.errors : []),
  );
  // A handful of sites failing a lookup is normal; flag only when most fail.
  const l = result.lookups;
  await record(db, "lookup", startedAt, {
    items: l.found,
    errors: l.checked > 0 && l.errors.length > l.checked / 2 ? l.errors : [],
  });
  return result;
}

export async function runCollectors({
  formdDays = 3,
  budgetMs = 240_000,
}: { formdDays?: number; budgetMs?: number } = {}): Promise<CollectResult> {
  const deadline = Date.now() + budgetMs;

  let formd: CollectResult["formd"];
  const formdStarted = new Date();
  try {
    // A filing saved by a run that failed partway may have no company yet;
    // rescans skip filings already stored, so link those first.
    for (const lead of await ownerDb.formDLead.findMany({ where: { companyId: null } })) {
      await linkFormDLead(ownerDb, lead);
    }
    const scan = await scanFormD({ days: formdDays, log: () => {} });
    formd = { leadsAdded: scan.leadsAdded, errors: scan.errors };
    await record(ownerDb, "formd", formdStarted, { items: scan.leadsAdded, errors: scan.errors });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    formd = { leadsAdded: 0, errors: [message] };
    await record(ownerDb, "formd", formdStarted, { items: 0, errors: [message] });
  }

  // The SEC scan can take much of the budget. Split what's left so discovery
  // gets time even after a slow scan, with room left for the daily board reads.
  const discoveryDeadline = Date.now() + Math.max(0, deadline - Date.now()) * 0.6;
  const discovery = await runDiscovery(ownerDb, discoveryDeadline);
  const boards = await checkWatchedBoards(ownerDb, deadline);
  return { formd, discovery, boards };
}

export type SourceStatus = {
  key: string;
  label: string;
  lastRunAt: string | null;
  lastOkAt: string | null;
  lastError: string | null;
  failingRuns: number;
  flagged: boolean;
};

/** Health of each source for the status panel, from the owner's run log. */
export async function sourceStatus(): Promise<SourceStatus[]> {
  return Promise.all(
    SOURCES.map(async ({ key, label }) => {
      const runs = await ownerDb.collectorRun.findMany({
        where: { source: key },
        orderBy: { startedAt: "desc" },
        take: 20,
      });
      const failingRuns = runs.findIndex((r) => r.ok);
      const streak = failingRuns === -1 ? runs.length : failingRuns;
      return {
        key,
        label,
        lastRunAt: runs[0]?.startedAt.toISOString() ?? null,
        lastOkAt: runs.find((r) => r.ok)?.startedAt.toISOString() ?? null,
        lastError: runs[0] && !runs[0].ok ? runs[0].error : null,
        failingRuns: streak,
        flagged: streak >= FLAG_AFTER,
      };
    }),
  );
}
