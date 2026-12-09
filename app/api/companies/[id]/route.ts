import { after, type NextRequest } from "next/server";
import type { BoardProvider, Prisma } from "@/app/generated/prisma/client";
import { PROVIDER_KEYS } from "@/lib/collectors/boards";
import { checkMailDomain, cleanDomain } from "@/lib/companies";
import { handle, InputError, readBody, text } from "@/lib/http";
import { leadInclude, loadNudges, loadTrackerRow, outreachInclude, toLeadRow, toOutreachItem } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";
import type { CompanyDetail, CompanyResearch, ContactItem } from "@/lib/types";

// The company page: signals, contacts, tracker row, and outreach history.
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/companies/[id]">) {
  const { db } = await getDb();
  const { id } = await ctx.params;
  const company = await db.company.findUnique({
    where: { id },
    include: {
      ...leadInclude,
      contacts: { orderBy: [{ source: "desc" }, { createdAt: "asc" }] },
      formDLeads: { orderBy: { dateFiled: "desc" }, take: 1 },
    },
  });
  if (!company) return Response.json({ error: "Company not found" }, { status: 404 });

  const profile = await getSearchProfile(db);
  const tracker = await loadTrackerRow(db, id, profile);
  const outreach = tracker
    ? await db.outreachRecord.findMany({
        where: { opportunityId: tracker.id },
        include: outreachInclude,
        orderBy: { sentAt: "desc" },
      })
    : [];

  // First look at each signal, for the "posting to first look" measure.
  after(() =>
    db.signal.updateMany({
      where: { companyId: id, firstViewedAt: null },
      data: { firstViewedAt: new Date() },
    }),
  );

  const lead = company.formDLeads[0];
  const detail: CompanyDetail = {
    lead: toLeadRow(company, profile, { full: true, nudges: await loadNudges(db) }),
    contacts: company.contacts.map(
      (c): ContactItem => ({
        id: c.id,
        name: c.name,
        title: c.title,
        email: c.email,
        emailStatus: c.emailStatus,
        reason: c.reason,
        source: c.source,
        linkedinUrl: c.linkedinUrl,
      }),
    ),
    tracker,
    outreach: outreach.map(toOutreachItem),
    principals: (lead?.principals as CompanyDetail["principals"]) ?? [],
    phone: lead?.phone ?? null,
    newsQuery: company.newsQuery,
    research: company.research as CompanyResearch | null,
    researchFetchedAt: company.researchFetchedAt?.toISOString() ?? null,
  };
  return Response.json(detail);
}

// Edit company facts. Setting a board by hand confirms it; a new domain is
// checked for mail records before any email is guessed.
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/companies/[id]">) {
  return handle(async () => {
    const { db } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    const existing = await db.company.findUnique({ where: { id } });
    if (!existing) return Response.json({ error: "Company not found" }, { status: 404 });

    const data: Prisma.CompanyUpdateInput = {};
    const domainText = text(body, "domain", 200);
    if (domainText !== undefined) {
      const domain = cleanDomain(domainText);
      if (domainText && !domain) throw new InputError("domain looks invalid");
      data.domain = domain;
      data.mailDomainOk = null;
    }
    for (const field of ["city", "state", "newsQuery"] as const) {
      const value = text(body, field, 200);
      if (value !== undefined) data[field] = value;
    }
    const stage = text(body, "stage", 60);
    if (stage !== undefined) {
      data.stage = stage;
      data.stageIsEstimate = false;
    }
    if (body.remote !== undefined) {
      if (typeof body.remote !== "boolean") throw new InputError("remote must be true or false");
      data.remote = body.remote;
    }
    if (body.boardProvider !== undefined || body.boardSlug !== undefined) {
      const provider = body.boardProvider;
      const slug = text(body, "boardSlug", 100);
      if (provider === null || !slug) {
        Object.assign(data, { boardProvider: null, boardSlug: null, boardConfirmed: false, openRoles: null });
      } else {
        if (!PROVIDER_KEYS.includes(provider as BoardProvider)) throw new InputError("Unknown board provider");
        Object.assign(data, { boardProvider: provider as BoardProvider, boardSlug: slug, boardConfirmed: true });
      }
    } else if (body.boardConfirmed !== undefined) {
      if (typeof body.boardConfirmed !== "boolean") throw new InputError("boardConfirmed must be true or false");
      data.boardConfirmed = body.boardConfirmed;
    }

    await db.company.update({ where: { id }, data });
    if (data.domain !== undefined) await checkMailDomain(db, id);
    return Response.json({ ok: true });
  });
}
