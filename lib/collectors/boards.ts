import type { BoardProvider, Prisma } from "@/app/generated/prisma/client";
import type { Db } from "@/lib/db";
import { domainStem } from "@/lib/formd/contacts";
import type { SearchProfile } from "@/lib/search-profile";
import { matchTitle } from "@/lib/titles";
import { findBoardLinks } from "./board-links";
import { FetchError, getHtml, getJson as fetchJson } from "./fetch";

// Public job-board feeds. Each provider returns the same normalized posting,
// and a missing board is reported as null rather than an error. These are the
// providers' documented public endpoints for embedding a company's jobs.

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
  try {
    return await fetchJson(url);
  } catch (err) {
    if (err instanceof FetchError) throw new BoardError(err.message);
    throw err;
  }
}

/** A provider's name for the company, where its API gives one. */
export async function boardCompanyName(provider: BoardProvider, slug: string) {
  try {
    if (provider === "greenhouse") {
      const data = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}`)) as { name?: string } | null;
      if (data?.name) return data.name;
    }
  } catch {
    // Fall back to the slug.
  }
  return slug
    .replace(/[-_.]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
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
  const results = await Promise.allSettled(attempts);
  const found = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  // When every lookup failed for a reason other than "no board here" (the
  // network or the providers are down), that's not an answer: throw so the
  // company is looked up again next run instead of being marked as having none.
  const failures = results.flatMap((r) =>
    r.status === "rejected" && !(r.reason instanceof Error && r.reason.message === "no board") ? [r.reason] : [],
  );
  if (!found.length && failures.length === results.length) {
    throw new BoardError(`Job boards couldn't be reached: ${failures[0] instanceof Error ? failures[0].message : failures[0]}`);
  }
  return found.sort((a, b) => b.postings.length - a.postings.length)[0] ?? null;
}

// Big companies list hundreds of roles; keep the matching ones and a sample of the rest.
const MAX_STORED_POSTINGS = 150;
const CAREERS_PATHS = ["", "/careers", "/jobs", "/company/careers"];

/**
 * Reads the company's own website for links to a job board. Used to find a
 * board without guessing, and to confirm a guessed one belongs to this company.
 */
export async function boardsOnSite(domain: string) {
  for (const path of CAREERS_PATHS) {
    const page = `https://${domain}${path}`;
    const html = await getHtml(page);
    if (!html) continue;
    const links = findBoardLinks(html);
    if (links.length) return { page, links };
  }
  return null;
}

export type BoardCheck = {
  provider: BoardProvider;
  openRoles: number;
  // New postings that fit the profile.
  newSignals: number;
  closed: number;
};

/**
 * Reads the company's board and records its postings as role signals (keyed
 * by URL, so reruns don't duplicate). Roles that left the board are marked
 * closed; roles that come back are reopened. Finds a board first if the
 * company has none: from its website when the domain is known, else by name.
 * A board named on the company's own site counts as confirmed. Returns null
 * when no board exists. Throws BoardError when the provider fails.
 */
export async function checkCompanyBoard(
  db: Db,
  companyId: string,
  profile: SearchProfile,
): Promise<BoardCheck | null> {
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId } });

  let provider = company.boardProvider;
  let slug = company.boardSlug;
  let confirmed = company.boardConfirmed;
  let careersUrl = company.careersUrl;
  let postings: Posting[] | null = null;

  if (provider && slug) {
    postings = await PROVIDERS[provider].fetch(slug);
  } else {
    const site = company.domain ? await boardsOnSite(company.domain) : null;
    for (const link of site?.links ?? []) {
      postings = await PROVIDERS[link.provider].fetch(link.slug);
      if (postings) {
        ({ provider, slug } = link);
        confirmed = true;
        careersUrl ??= site!.page;
        break;
      }
    }
    if (!postings) {
      const found = await findBoard(company.name, company.domain);
      if (found) ({ provider, slug, postings } = found);
    }
  }

  if (!provider || !slug || !postings) {
    await db.company.update({
      where: { id: companyId },
      data: { boardCheckedAt: new Date(), openRoles: null },
    });
    return null;
  }

  // A board found by name is confirmed when the company's own site links to it.
  if (!confirmed && company.domain) {
    const site = await boardsOnSite(company.domain);
    if (site?.links.some((l) => l.provider === provider && l.slug.toLowerCase() === slug!.toLowerCase())) {
      confirmed = true;
      careersUrl ??= site.page;
    }
  }

  const fits = (p: Posting) => matchTitle(p.title, profile).ok;
  const keep = [...postings.filter(fits), ...postings.filter((p) => !fits(p))].slice(0, MAX_STORED_POSTINGS);
  const live = new Set(postings.map((p) => p.url));
  const known = await db.signal.findMany({
    where: { companyId, type: "board_posting" },
    select: { id: true, sourceUrl: true, closedAt: true, details: true },
  });
  const knownUrls = new Map(known.map((k) => [k.sourceUrl, k]));

  let newSignals = 0;
  for (const p of keep) {
    const existing = knownUrls.get(p.url);
    if (existing) {
      if (existing.closedAt) await db.signal.update({ where: { id: existing.id }, data: { closedAt: null } });
      continue;
    }
    const taken = await db.signal.findUnique({ where: { sourceUrl: p.url }, select: { id: true } });
    if (taken) continue;
    await db.signal.create({
      data: {
        companyId,
        type: "board_posting",
        title: p.title,
        sourceUrl: p.url,
        sourceDate: p.postedAt,
        details: { location: p.location, remote: p.remote, salary: p.salary, provider } as Prisma.InputJsonValue,
      },
    });
    if (fits(p)) newSignals++;
  }

  // Roles from this board that are no longer listed have closed.
  const gone = known.filter(
    (k) => !k.closedAt && !live.has(k.sourceUrl) && (k.details as { provider?: string } | null)?.provider === provider,
  );
  if (gone.length) {
    await db.signal.updateMany({ where: { id: { in: gone.map((g) => g.id) } }, data: { closedAt: new Date() } });
  }

  await db.company.update({
    where: { id: companyId },
    data: {
      boardProvider: provider,
      boardSlug: slug,
      boardConfirmed: confirmed,
      careersUrl,
      boardCheckedAt: new Date(),
      openRoles: postings.length,
    },
  });
  return { provider, openRoles: postings.length, newSignals, closed: gone.length };
}
