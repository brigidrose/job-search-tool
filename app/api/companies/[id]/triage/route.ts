import { after, type NextRequest } from "next/server";
import { checkCompanyBoard } from "@/lib/collectors/boards";
import { findDomain } from "@/lib/companies";
import { demoFetchAllowed } from "@/lib/demo";
import { handle, InputError, readBody, text } from "@/lib/http";
import { saveLead } from "@/lib/leads";
import { getSearchProfile } from "@/lib/search-profile-server";
import { getDb } from "@/lib/session";

// Save, skip (with a reason), or restore a skipped lead.
export async function POST(request: NextRequest, ctx: RouteContext<"/api/companies/[id]/triage">) {
  return handle(async () => {
    const { db, isDemo } = await getDb();
    const { id } = await ctx.params;
    const body = await readBody(request);
    const company = await db.company.findUnique({
      where: { id },
      include: { opportunity: { include: { _count: { select: { outreach: true } } } } },
    });
    if (!company) return Response.json({ error: "Company not found" }, { status: 404 });

    switch (body?.action) {
      case "save": {
        const profile = await getSearchProfile(db);
        await saveLead(db, id, profile);
        // Look for a domain and a job board without making the user wait.
        if (!isDemo || (await demoFetchAllowed(db))) {
          after(async () => {
            await findDomain(db, id).catch(() => null);
            if (!company.boardCheckedAt) await checkCompanyBoard(db, id, profile).catch(() => null);
          });
        }
        break;
      }
      case "skip": {
        const reason = text(body, "reason", 300) ?? "No reason given";
        await db.opportunity.upsert({
          where: { companyId: id },
          update: { skippedReason: reason },
          create: { companyId: id, skippedReason: reason },
        });
        break;
      }
      case "restore": {
        const opp = company.opportunity;
        if (!opp) break;
        // A lead that was only skipped goes back to the feed.
        if (!opp.savedAt && opp._count.outreach === 0) {
          await db.opportunity.delete({ where: { id: opp.id } });
        } else {
          await db.opportunity.update({
            where: { id: opp.id },
            data: { skippedReason: null },
          });
        }
        break;
      }
      default:
        throw new InputError("action must be save, skip, or restore");
    }
    return Response.json({ ok: true });
  });
}
