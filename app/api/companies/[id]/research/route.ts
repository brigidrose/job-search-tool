import type { NextRequest } from "next/server";
import type { Prisma } from "@/app/generated/prisma/client";
import { demoFetchAllowed } from "@/lib/demo";
import { filingUrl } from "@/lib/formd/edgar";
import { researchCompany } from "@/lib/research";
import { getDb } from "@/lib/session";

// Fetches company research (funding, stage, news, hiring) and caches it on the company.
export async function POST(_request: NextRequest, ctx: RouteContext<"/api/companies/[id]/research">) {
  const { db, isDemo } = await getDb();
  const { id } = await ctx.params;
  const company = await db.company.findUnique({
    where: { id },
    include: { formDLeads: { orderBy: { dateFiled: "desc" }, take: 1 } },
  });
  if (!company) return Response.json({ error: "Company not found" }, { status: 404 });
  if (isDemo && !(await demoFetchAllowed(db))) {
    return Response.json(
      { error: "The demo has reached its research limit for this hour. Try again later." },
      { status: 429 },
    );
  }

  const lead = company.formDLeads[0];
  const research = await researchCompany({
    companyName: company.name,
    companyDomain: company.domain,
    newsQuery: company.newsQuery,
    formD: lead && {
      totalOfferingAmount: lead.totalOfferingAmount,
      totalAmountSold: lead.totalAmountSold,
      dateFiled: lead.dateFiled,
      filingUrl: filingUrl(lead.cik, lead.accessionNumber),
    },
  });
  await db.company.update({
    where: { id },
    data: {
      research: research as unknown as Prisma.InputJsonValue,
      researchFetchedAt: new Date(),
    },
  });
  return Response.json({ research });
}
