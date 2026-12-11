import type { BoardProvider, Prisma } from "@/app/generated/prisma/client";
import { parseBoardLink } from "@/lib/collectors/board-links";
import { boardCompanyName, PROVIDERS } from "@/lib/collectors/boards";
import { getHtml } from "@/lib/collectors/fetch";
import { cleanDomain, upsertCompany } from "@/lib/companies";
import type { Db } from "@/lib/db";
import { saveLead } from "@/lib/leads";
import type { SearchProfile } from "@/lib/search-profile";
import { whoToContact } from "@/lib/titles";

// "I just applied": paste the job link, and ScoutReach fills in the company
// and role, records the application, and sets a follow-up.

export type AppliedPreview = {
  jobUrl: string;
  companyName: string;
  roleTitle: string | null;
  location: string | null;
  // Where the details came from, so the user knows what to double-check.
  source: "board" | "page" | "link";
};

const DEFAULT_FOLLOW_UP_DAYS = 3;

function meta(html: string, property: string) {
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, "i")) ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`, "i"));
  return m?.[1]?.trim() ?? null;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

/** Reads what it can from the job link. Never fails: unknown fields come back empty. */
export async function previewApplied(jobUrl: string, db?: Db): Promise<AppliedPreview> {
  const board = parseBoardLink(jobUrl);
  if (board) {
    // A company already on file with this board keeps its name.
    const known = db ? await companyWithBoard(db, board.provider, board.slug) : null;
    const companyName = known?.name ?? (await boardCompanyName(board.provider, board.slug));
    const postings = await PROVIDERS[board.provider].fetch(board.slug).catch(() => null);
    const posting = board.jobId ? postings?.find((p) => p.url.includes(board.jobId!)) : undefined;
    if (posting) {
      return { jobUrl, companyName, roleTitle: posting.title, location: posting.location, source: "board" };
    }
    // The role may be unlisted or closed; fall back to the page itself.
    const page = await fromPage(jobUrl);
    return { ...page, companyName, source: page.roleTitle ? "page" : "link" };
  }
  return fromPage(jobUrl);
}

function companyWithBoard(db: Db, provider: BoardProvider, slug: string) {
  return db.company.findFirst({ where: { boardProvider: provider, boardSlug: { equals: slug, mode: "insensitive" } } });
}

async function fromPage(jobUrl: string): Promise<AppliedPreview> {
  const domain = cleanDomain(jobUrl);
  const fallbackName = domain ? domain.split(".")[0].replace(/\b\w/g, (c) => c.toUpperCase()) : "";
  const html = await getHtml(jobUrl);
  if (!html) return { jobUrl, companyName: fallbackName, roleTitle: null, location: null, source: "link" };
  const title = decode(meta(html, "og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
  const site = meta(html, "og:site_name");
  // "Senior PM - Acme" or "Senior PM at Acme | Careers": split off the company.
  const parts = title.split(/\s+(?:[-–|]|at)\s+/);
  return {
    jobUrl,
    companyName: decode(site ?? (parts.length > 1 ? parts[1] : fallbackName)),
    roleTitle: parts[0] || null,
    location: null,
    source: "page",
  };
}

export type AppliedInput = {
  jobUrl: string;
  companyName: string;
  roleTitle: string | null;
  location: string | null;
  followUpDays?: number;
};

/** Records the application: company, the role as a signal, a saved lead marked applied, and a follow-up. */
export async function recordApplied(db: Db, input: AppliedInput, profile: SearchProfile) {
  const board = parseBoardLink(input.jobUrl);
  const known = board ? await companyWithBoard(db, board.provider, board.slug) : null;
  const company =
    known ??
    (await upsertCompany(db, {
      name: input.companyName,
      domain: board ? null : cleanDomain(input.jobUrl),
    }));
  const fill: Prisma.CompanyUpdateInput = {};
  if (!company.discoveredVia) fill.discoveredVia = "manual";
  if (board && !company.boardProvider) {
    fill.boardProvider = board.provider;
    fill.boardSlug = board.slug;
    fill.boardConfirmed = true;
  }
  if (Object.keys(fill).length) await db.company.update({ where: { id: company.id }, data: fill });

  if (input.roleTitle && !(await db.signal.findUnique({ where: { sourceUrl: input.jobUrl } }))) {
    await db.signal.create({
      data: {
        companyId: company.id,
        type: "board_posting",
        title: input.roleTitle,
        sourceUrl: input.jobUrl,
        details: { location: input.location, remote: /\bremote\b/i.test(input.location ?? ""), provider: board?.provider },
      },
    });
  }

  const opp = await saveLead(db, company.id, profile);
  const days = input.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS;
  const now = new Date();
  await db.opportunity.update({
    where: { id: opp.id },
    data: {
      roleTitle: input.roleTitle ?? opp.roleTitle,
      jobUrl: input.jobUrl,
      ...(opp.status === "found" ? { status: "applied" as const, statusChangedAt: now } : {}),
      dateApplied: opp.dateApplied ?? now,
      followUpAt: days ? new Date(now.getTime() + days * 86_400_000) : null,
    },
  });

  const contacts = await db.contact.findMany({ where: { companyId: company.id }, orderBy: { createdAt: "asc" } });
  return {
    companyId: company.id,
    companyName: company.name,
    opportunityId: opp.id,
    followUpDays: days,
    lookFor: whoToContact(input.roleTitle, profile),
    contacts: contacts.map((c) => ({ id: c.id, name: c.name, title: c.title, email: c.email, emailStatus: c.emailStatus })),
  };
}
