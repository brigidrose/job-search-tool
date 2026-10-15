import type { BoardProvider } from "@/app/generated/prisma/client";
import type { Db } from "@/lib/db";
import { domainStem } from "@/lib/formd/contacts";
import { matchingTitle } from "@/lib/scoring";
import type { SearchProfile } from "@/lib/search-profile";

// Public job-board feeds. Each provider returns the same normalized posting,
// and a missing board is reported as null rather than an error.

const TIMEOUT_MS = 8000;

export type Posting = {
  title: string;
  url: string;
  location: string | null;
  remote: boolean;
  postedAt: Date | null;
  salary: string | null;
};

export class BoardError extends Error {}

async function getJson(url: string): Promise<unknown | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 404) return null;
  if (!res.ok) throw new BoardError(`HTTP ${res.status}`);
  return res.json();
}

function date(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? null : d;
}

const isRemoteText = (text: string | null | undefined) => !!text && /\bremote\b/i.test(text);

type Provider = {
  label: string;
  boardUrl: (slug: string) => string;
  // null = no board under this slug
  fetch: (slug: string) => Promise<Posting[] | null>;
};

export const PROVIDERS: Record<BoardProvider, Provider> = {
  greenhouse: {
    label: "Greenhouse",
    boardUrl: (s) => `https://boards.greenhouse.io/${s}`,
    fetch: async (s) => {
      const data = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${s}/jobs`)) as {
        jobs: { title: string; absolute_url: string; location?: { name?: string }; first_published?: string; updated_at?: string }[];
      } | null;
      return data
        ? data.jobs.map((j) => ({
            title: j.title.trim(),
            url: j.absolute_url,
            location: j.location?.name ?? null,
            remote: isRemoteText(j.location?.name),
            postedAt: date(j.first_published ?? j.updated_at),
            salary: null,
          }))
        : null;
    },
  },
  lever: {
    label: "Lever",
    boardUrl: (s) => `https://jobs.lever.co/${s}`,
    fetch: async (s) => {
      const data = (await getJson(`https://api.lever.co/v0/postings/${s}?mode=json`)) as
        | {
            text: string;
            hostedUrl: string;
            categories?: { location?: string };
            workplaceType?: string;
            createdAt?: number;
            salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
          }[]
        | null;
      return data
        ? data.map((j) => ({
            title: j.text.trim(),
            url: j.hostedUrl,
            location: j.categories?.location ?? null,
            remote: j.workplaceType === "remote" || isRemoteText(j.categories?.location),
            postedAt: date(j.createdAt),
            salary:
              j.salaryRange?.min && j.salaryRange?.max
                ? `${j.salaryRange.currency ?? ""} ${j.salaryRange.min.toLocaleString("en-US")}–${j.salaryRange.max.toLocaleString("en-US")}${j.salaryRange.interval ? ` ${j.salaryRange.interval.replace(/-/g, " ")}` : ""}`.trim()
                : null,
          }))
        : null;
    },
  },
  ashby: {
    label: "Ashby",
    boardUrl: (s) => `https://jobs.ashbyhq.com/${s}`,
    fetch: async (s) => {
      const data = (await getJson(
        `https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=true`,
      )) as {
        jobs: {
          title: string;
          jobUrl: string;
          location?: string;
          isRemote?: boolean;
          workplaceType?: string;
          publishedAt?: string;
          isListed?: boolean;
          compensation?: { compensationTierSummary?: string };
        }[];
      } | null;
      return data
        ? data.jobs
            .filter((j) => j.isListed !== false)
            .map((j) => ({
              title: j.title.trim(),
              url: j.jobUrl,
              location: j.location ?? null,
              remote: !!j.isRemote || /remote/i.test(j.workplaceType ?? ""),
              postedAt: date(j.publishedAt),
              salary: j.compensation?.compensationTierSummary ?? null,
            }))
        : null;
    },
  },
  workable: {
    label: "Workable",
    boardUrl: (s) => `https://apply.workable.com/${s}/`,
    fetch: async (s) => {
      const data = (await getJson(`https://apply.workable.com/api/v1/widget/accounts/${s}`)) as {
        jobs: {
          title: string;
          url: string;
          city?: string;
          state?: string;
          country?: string;
          telecommuting?: boolean;
          published_on?: string;
        }[];
      } | null;
      return data
        ? data.jobs.map((j) => ({
            title: j.title.trim(),
            url: j.url,
            location: [j.city, j.state, j.country].filter(Boolean).join(", ") || null,
            remote: !!j.telecommuting,
            postedAt: date(j.published_on),
            salary: null,
          }))
        : null;
    },
  },
  smartrecruiters: {
    label: "SmartRecruiters",
    boardUrl: (s) => `https://jobs.smartrecruiters.com/${s}`,
    fetch: async (s) => {
      const data = (await getJson(
        `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100`,
      )) as {
        content: {
          id: string;
          name: string;
          releasedDate?: string;
          location?: { fullLocation?: string; city?: string; remote?: boolean };
        }[];
      } | null;
      // SmartRecruiters answers an unknown company with an empty list, so
      // "no postings" and "no board" look the same here.
      if (!data || data.content.length === 0) return null;
      return data.content.map((j) => ({
        title: j.name.trim(),
        url: `https://jobs.smartrecruiters.com/${s}/${j.id}`,
        location: j.location?.fullLocation ?? j.location?.city ?? null,
        remote: !!j.location?.remote,
        postedAt: date(j.releasedDate),
        salary: null,
      }));
    },
  },
};

export const PROVIDER_KEYS = Object.keys(PROVIDERS) as BoardProvider[];

/** Likely board names for a company: from its domain and its name. */
export function slugCandidates(name: string, domain: string | null) {
  const base = name.toLowerCase().replace(/\b(inc|llc|corp|co|ltd|pbc)\b\.?/g, "").trim();
  return [
    ...new Set(
      [
        domain?.split(".")[0],
        domainStem(name),
        base.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      ].filter((s): s is string => !!s && s.length >= 3),
    ),
  ];
}

/**
 * Looks for the company's board across all providers. Matched by name only,
 * so the result is a guess until the user confirms it. The board with the
 * most postings wins when several respond.
 */
export async function findBoard(name: string, domain: string | null) {
  const attempts = PROVIDER_KEYS.flatMap((provider) =>
    slugCandidates(name, domain).map(async (slug) => {
      const postings = await PROVIDERS[provider].fetch(slug);
      if (!postings || postings.length === 0) throw new Error("no board");
      return { provider, slug, postings };
    }),
  );
  const found = (await Promise.allSettled(attempts)).flatMap((r) =>
    r.status === "fulfilled" ? [r.value] : [],
  );
  return found.sort((a, b) => b.postings.length - a.postings.length)[0] ?? null;
}

export type BoardCheck = {
  provider: BoardProvider;
  openRoles: number;
  newSignals: number;
};

/**
 * Fetches the company's board and records postings that match the profile's
 * titles as board_posting signals (keyed by URL, so reruns don't duplicate).
 * Finds a board first if the company has none. Returns null when no board
 * exists. Throws BoardError when the provider fails.
 */
export async function checkCompanyBoard(
  db: Db,
  companyId: string,
  profile: SearchProfile,
): Promise<BoardCheck | null> {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId } });

  let provider = company.boardProvider;
  let slug = company.boardSlug;
  let postings: Posting[] | null = null;

  if (provider && slug) {
    postings = await PROVIDERS[provider].fetch(slug);
  } else {
    const found = await findBoard(company.name, company.domain);
    if (found) ({ provider, slug, postings } = found);
  }

  if (!provider || !slug || !postings) {
    await db.company.update({
      where: { id: companyId },
      data: { boardCheckedAt: new Date(), openRoles: null },
    });
    return null;
  }

  const matching = postings.filter(
    (p) => profile.jobTitles.length === 0 || matchingTitle(p.title, profile.jobTitles),
  );
  let newSignals = 0;
  for (const p of matching) {
    const existing = await db.signal.findUnique({ where: { sourceUrl: p.url } });
    if (existing) continue;
    await db.signal.create({
      data: {
        companyId,
        type: "board_posting",
        title: p.title,
        sourceUrl: p.url,
        sourceDate: p.postedAt,
        details: { location: p.location, remote: p.remote, salary: p.salary, provider },
      },
    });
    newSignals++;
  }

  await db.company.update({
    where: { id: companyId },
    data: { boardProvider: provider, boardSlug: slug, boardCheckedAt: new Date(), openRoles: postings.length },
  });
  return { provider, openRoles: postings.length, newSignals };
}
