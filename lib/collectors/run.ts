import type { BoardProvider } from "@/app/generated/prisma/client";
import { linkFormDLead } from "@/lib/companies";
import { ownerDb, type Db } from "@/lib/db";
import { scanFormD } from "@/lib/formd/scan";
import { getSearchProfile } from "@/lib/search-profile-server";
import { BoardError, checkCompanyBoard, PROVIDER_KEYS, PROVIDERS } from "./boards";

// Runs every collector and records one CollectorRun row per source, so a
// failing source is visible in the app. Collectors only ever write to the
// owner's data; the demo copies what it needs from there.

export const SOURCES = [
  { key: "formd", label: "SEC Form D" },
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
  boards: { companiesChecked: number; newSignals: number; errors: number; unfinished: number };
};

/**
 * Board checks for every tracked company (saved, not skipped), oldest check
 * first, until `deadline`. Companies not reached are picked up next run.
 */
export async function checkTrackedBoards(db: Db, deadline: number) {
  const profile = await getSearchProfile(db);
  const companies = await db.company.findMany({
    where: { opportunity: { savedAt: { not: null }, skippedReason: null } },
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

  const boards = await checkTrackedBoards(ownerDb, deadline);
  return { formd, boards };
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
